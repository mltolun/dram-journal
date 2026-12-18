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

  // Best-effort user lookup for segmentation joins.
  let userId = null
  try {
    const res = await sbFetch(env, `email_events`, {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ email, user_id: userId, kind: evt.data?.tags?.kind || evt.data?.subject || 'unknown', event }),
    })
    if (!res.ok) console.error('email_events insert failed', res.status, await res.text())
  } catch (e) {
    console.error('email webhook failed', e)
  }
  return new Response('ok', { status: 200 })
}
