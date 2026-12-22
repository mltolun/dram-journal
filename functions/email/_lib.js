// Shared helpers for the e-mail Pages Functions (webhook + unsubscribe).
// Secrets (Pages env vars): SUPABASE_URL, SUPABASE_SERVICE_KEY,
// RESEND_WEBHOOK_SECRET (whsec_…), UNSUBSCRIBE_SECRET.

export async function hmacHex(secret, message) {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Token format shared with scripts/lib/email-prefs.js: kind.email.sig16 */
export async function signToken(secret, email, kind) {
  const sig = (await hmacHex(secret, `${kind}:${email.toLowerCase()}`)).slice(0, 16)
  return `${kind}.${email}.${sig}`
}

export async function verifyToken(secret, token) {
  const parts = String(token || '').split('.')
  if (parts.length !== 3) return null
  // e-mail may itself contain dots — kind is first segment, sig is last
  const sig = parts.pop()
  const kind = parts.shift()
  const email = parts.join('.')
  const expected = (await hmacHex(secret, `${kind}:${email.toLowerCase()}`)).slice(0, 16)
  return expected === sig ? { email: email.toLowerCase(), kind } : null
}

export function sbFetch(env, path, init = {}) {
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })
}

export const KINDS = { weekly: 'weekly', reminders: 'reminders', social: 'social', updates: 'updates', activity: 'activity' }
