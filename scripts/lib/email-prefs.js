// Shared by every e-mail script: where links point, and who has opted out.
//
// Preferences live in the auth user's user_metadata.email_prefs, written by
// the app's "Email preferences" panel (src/components/EmailPrefsPanel.vue):
//   { weekly: bool, reminders: bool, activity: bool }
// A missing key means "on".

export const APP_URL = 'https://dramjournal.online'

/** Deep link into the app; see DEEP_LINKS in src/views/AppView.vue. */
export function appLink(open) {
  return open ? `${APP_URL}/app?open=${encodeURIComponent(open)}` : `${APP_URL}/app`
}

export const EMAIL_PREFS_URL = appLink('email-settings')

/** @param {'weekly'|'reminders'|'activity'} kind */
export function wantsEmail(user, kind) {
  const prefs = user?.user_metadata?.email_prefs
  return !(prefs && typeof prefs === 'object' && prefs[kind] === false)
}

import { createHmac } from 'node:crypto'

/** RFC 8058 one-click unsubscribe URL (handled by functions/email/unsubscribe.js). */
export function unsubscribeUrl(email, kind) {
  const secret = process.env.UNSUBSCRIBE_SECRET || process.env.SUPABASE_SERVICE_KEY || ''
  if (!secret || !email) return EMAIL_PREFS_URL
  const sig = createHmac('sha256', secret).update(`${kind}:${String(email).toLowerCase()}`).digest('hex').slice(0, 16)
  return `${APP_URL}/email/unsubscribe?t=${encodeURIComponent(`${kind}.${email}.${sig}`)}`
}

export function unsubscribeHeaders(email, kind) {
  return {
    'List-Unsubscribe': `<${unsubscribeUrl(email, kind)}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  }
}

/** Record a send in email_events (best-effort; table may not exist yet). */
export async function recordSend(sb, email, kind, userId = null) {
  try {
    await sb.from('email_events').insert({ email: String(email).toLowerCase(), user_id: userId, kind, event: 'sent' })
  } catch { /* migration pending — never block sending */ }
}

/** True when any e-mail was already sent to this address today (UTC). */
export async function sentToday(sb, email) {
  try {
    const since = new Date()
    since.setUTCHours(0, 0, 0, 0)
    const { data } = await sb
      .from('email_events')
      .select('id')
      .eq('email', String(email).toLowerCase())
      .eq('event', 'sent')
      .gte('created_at', since.toISOString())
      .limit(1)
    return Boolean(data?.length)
  } catch { return false }
}
