// Resend webhook receiver: records delivered/opened/clicked/bounced/
// complained events into email_events so senders can measure engagement
// and apply sunset/frequency policy on real signal (see
// docs/ENGAGEMENT_REVIEW.md §3).
//
// Configure in Resend: endpoint https://dramjournal.online/email/webhook,
// events: email.delivered, email.opened, email.clicked, email.bounced,
// email.complained. Secret: the whsec_… signing secret (Svix scheme).

import { sbFetch } from './_lib.js'

function b64ToBytes(b64) {
  const bin = atob(b64.replace(/_/g, '/').replace(/-/g, '+'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function verifySvix(secret, headers, payload) {
  const id = headers.get('svix-id')
  const ts = headers.get('svix-timestamp')
  const sigHeader = headers.get('svix-signature')
  if (!id || !ts || !sigHeader || !secret) return false
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false
  const keyBytes = b64ToBytes(secret.replace(/^whsec_/, ''))
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${ts}.${payload}`))
  const expected = btoa(String.fromCharCode(...new Uint8Array(sig)))
  return sigHeader.split(' ').some((part) => {
    const [version, value] = part.split(',')
    return version === 'v1' && value === expected
  })
}

const EVENT_MAP = {
  'email.delivered': 'delivered',
  'email.opened': 'opened',
  'email.clicked': 'clicked',
  'email.bounced': 'bounced',
  'email.complained': 'complained',
  'email.failed': 'failed',
}

/** Resend tags arrive as [{name, value}] (or an object in older payloads). */
function kindOf(evt) {
  const tags = evt.data?.tags
  if (Array.isArray(tags)) return tags.find((t) => t?.name === 'kind')?.value || 'unknown'
  if (tags && typeof tags === 'object') return tags.kind || 'unknown'
  return 'unknown'
}

/** Best-effort join key for segmentation; null never blocks the event write. */
async function userIdForEmail(env, email) {
  try {
    const res = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?email=${encodeURIComponent(email)}`, {
      headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` },
    })
    if (!res.ok) return null
    const data = await res.json().catch(() => null)
    return data?.users?.[0]?.id ?? null
  } catch { return null }
}

export async function onRequestPost(ctx) {
  const { request, env } = ctx
  const payload = await request.text()
  if (!(await verifySvix(env.RESEND_WEBHOOK_SECRET, request.headers, payload))) {
    return new Response('invalid signature', { status: 401 })
  }
  let evt
  try { evt = JSON.parse(payload) } catch { return new Response('bad json', { status: 400 }) }
  const event = EVENT_MAP[evt.type]
  if (!event) return new Response('ignored', { status: 200 })

  const email = (evt.data?.to?.[0] || evt.data?.email || '').toLowerCase()
  if (!email) return new Response('no recipient', { status: 200 })

  const userId = await userIdForEmail(env, email)
  // Svix retries on non-2xx; the same provider event must not be counted twice.
  const providerEventId = request.headers.get('svix-id')
    ? `${request.headers.get('svix-id')}:${event}`
    : null
  const row = { email, user_id: userId, kind: kindOf(evt), event, provider_event_id: providerEventId }

  try {
    let res = await sbFetch(env, providerEventId ? 'email_events?on_conflict=provider_event_id' : 'email_events', {
      method: 'POST',
      headers: { Prefer: providerEventId ? 'resolution=ignore-duplicates,return=minimal' : 'return=minimal' },
      body: JSON.stringify(row),
    })
    // Deploy-order tolerance: the dedupe column may not exist yet.
    if (!res.ok && providerEventId) {
      const { provider_event_id: _drop, ...legacyRow } = row
      res = await sbFetch(env, 'email_events', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(legacyRow),
      })
    }
    if (!res.ok) console.error('email_events insert failed', res.status, await res.text())
  } catch (e) {
    console.error('email webhook failed', e)
  }
  return new Response('ok', { status: 200 })
}
