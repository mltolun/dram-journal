// Per-user e-mail preferences, stored in the Supabase auth user's
// user_metadata.email_prefs (no schema change needed). Missing keys mean
// "on", so existing users keep receiving what they receive today.
// scripts/lib/email-prefs.js reads the same shape when sending.

export const EMAIL_PREF_KEYS = ['weekly', 'reminders', 'social', 'updates']

// `activity` was the single bucket for everything notification-shaped. It is
// split into `social` (follows, shared drams) and `updates` (feature-request
// replies), both inheriting an existing `activity` choice so nobody's
// preference silently flips.
export function readEmailPrefs(user) {
  const stored = user?.user_metadata?.email_prefs
  const src = stored && typeof stored === 'object' ? stored : {}
  const legacy = src.activity !== false
  return Object.fromEntries(EMAIL_PREF_KEYS.map(k => {
    if (k === 'social' || k === 'updates') return [k, src[k] !== undefined ? src[k] !== false : legacy]
    return [k, src[k] !== false]
  }))
}
