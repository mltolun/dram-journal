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

/**
 * Tag an app link so the client can attribute the session back to the
 * e-mail stream that produced it (AppView strips these and tracks
 * `email_click`). Keeps appLink() itself unchanged for deep-link tests.
 */
export function withCampaign(url, campaign) {
  if (!campaign) return url
  const sep = url.includes('?') ? '&' : '?'
  return `${url}${sep}utm_source=email&utm_campaign=${encodeURIComponent(campaign)}`
}

/**
 * @param {'weekly'|'reminders'|'social'|'updates'|'activity'} kind
 * `social` and `updates` inherit a legacy `activity: false` choice until the
 * user touches the new toggles (see src/lib/emailPrefs.js).
 */
export function wantsEmail(user, kind) {
  const prefs = user?.user_metadata?.email_prefs
  if (!prefs || typeof prefs !== 'object') return true
  if (prefs[kind] === false) return false
  if ((kind === 'social' || kind === 'updates') && prefs[kind] === undefined && prefs.activity === false) return false
  return true
}

import { createHmac } from 'node:crypto'

// GitHub Pages cannot host the public endpoint one-click unsubscribe needs.
// When UNSUBSCRIBE_ENDPOINT is set (e.g. a Supabase Edge Function URL),
// footers and List-Unsubscribe headers use it; otherwise they fall back to
// the signed-in preferences page and no one-click header is sent.
export const UNSUBSCRIBE_ENDPOINT = process.env.UNSUBSCRIBE_ENDPOINT || ''

/** Signed unsubscribe URL (kind.email.sig16), or the preferences page. */
export function unsubscribeUrl(email, kind) {
  if (!UNSUBSCRIBE_ENDPOINT) return EMAIL_PREFS_URL
  const secret = process.env.UNSUBSCRIBE_SECRET || process.env.SUPABASE_SERVICE_KEY || ''
  if (!secret || !email) return EMAIL_PREFS_URL
  const sig = createHmac('sha256', secret).update(`${kind}:${String(email).toLowerCase()}`).digest('hex').slice(0, 16)
  return `${UNSUBSCRIBE_ENDPOINT}?t=${encodeURIComponent(`${kind}.${email}.${sig}`)}`
}

export function unsubscribeHeaders(email, kind) {
  if (!UNSUBSCRIBE_ENDPOINT) return {}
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

/**
 * Hard suppression: an address that bounced or complained must never be
 * mailed again. Checked by every sender before it hands anything to Resend.
 */
export async function isSuppressed(sb, email) {
  try {
    const { data } = await sb
      .from('email_events')
      .select('id')
      .eq('email', String(email).toLowerCase())
      .in('event', ['bounced', 'complained'])
      .limit(1)
    return Boolean(data?.length)
  } catch { return false }
}

/** Hour of day (0–23) in the user's timezone; falls back to UTC. */
export function localHour(timezone, date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric', hourCycle: 'h23', timeZone: timezone || 'UTC',
    }).formatToParts(date)
    return Number(parts.find(p => p.type === 'hour')?.value ?? date.getUTCHours())
  } catch {
    return date.getUTCHours()
  }
}

/** Quiet hours, default 22:00–06:00 local. Handles windows that wrap midnight. */
export function inQuietHours(timezone, start = 22, end = 6, date = new Date()) {
  const h = localHour(timezone, date)
  return start <= end ? (h >= start && h < end) : (h >= start || h < end)
}

/** Morning window for digest-style sends (default 06:00–12:00 local). */
export function isLocalMorning(timezone, start = 6, end = 12, date = new Date()) {
  const h = localHour(timezone, date)
  return h >= start && h < end
}

/** Day of week (0=Sun…6=Sat) in the user's timezone. */
export function localDow(timezone, date = new Date()) {
  try {
    const name = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: timezone || 'UTC' }).format(date)
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(name)
  } catch {
    return date.getUTCDay()
  }
}
