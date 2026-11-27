// Per-user e-mail preferences, stored in the Supabase auth user's
// user_metadata.email_prefs (no schema change needed). Missing keys mean
// "on", so existing users keep receiving what they receive today.
// scripts/lib/email-prefs.js reads the same shape when sending.

export const EMAIL_PREF_KEYS = ['weekly', 'reminders', 'activity']

export function readEmailPrefs(user) {
  const stored = user?.user_metadata?.email_prefs
  const src = stored && typeof stored === 'object' ? stored : {}
  return Object.fromEntries(EMAIL_PREF_KEYS.map(k => [k, src[k] !== false]))
}
