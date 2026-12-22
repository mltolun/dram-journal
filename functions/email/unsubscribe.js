// One-click unsubscribe (RFC 8058): GET shows a confirmation page,
// POST (List-Unsubscribe-Post) unsubscribes immediately. The token is
// HMAC(kind:email) signed with UNSUBSCRIBE_SECRET (falling back to the
// service key, exactly like scripts/lib/email-prefs.js unsubscribeUrl()).

import { sbFetch, verifyToken, KINDS } from './_lib.js'

async function applyUnsubscribe(env, email, kind) {
  if (!KINDS[kind]) return false
  // Find the auth user by e-mail via the Admin API.
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users?email=${encodeURIComponent(email)}`, {
    headers: { apikey: env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}` },
  })
  if (!res.ok) return false
  const data = await res.json().catch(() => null)
  const user = data?.users?.[0]
  if (!user) return false
  const prefs = { ...(user.user_metadata?.email_prefs || {}), [kind]: false }
  const upd = await fetch(`${env.SUPABASE_URL}/auth/v1/admin/users/${user.id}`, {
    method: 'PUT',
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ user_metadata: { ...(user.user_metadata || {}), email_prefs: prefs } }),
  })
  return upd.ok
}

export async function onRequestGet(ctx) {
  const { request, env } = ctx
  const token = new URL(request.url).searchParams.get('t') || ''
  const parsed = await verifyToken(env.UNSUBSCRIBE_SECRET || env.SUPABASE_SERVICE_KEY || '', token)
  if (!parsed) return new Response('Invalid or expired link.', { status: 400 })
  const ok = await applyUnsubscribe(env, parsed.email, parsed.kind)
  return new Response(
    ok
      ? `<!doctype html><title>Unsubscribed</title><body style="font-family:sans-serif;padding:40px">You have been unsubscribed from ${parsed.kind} e-mails from The Dram Journal. You can change this any time in the app under Email preferences.</body>`
      : 'Could not process that unsubscribe link.',
    { status: ok ? 200 : 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )
}

export const onRequestPost = onRequestGet
