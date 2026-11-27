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
