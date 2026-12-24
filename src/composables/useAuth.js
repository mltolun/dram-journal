import { storage } from '../lib/storage.js'
import { ref } from 'vue'
import { sb } from '../lib/supabase.js'
import { useI18n, detectLocale } from './useI18n.js'
import { appUrl } from '../lib/links.js'
import { withTimeout } from '../lib/withTimeout.js'
import { guestClear } from '../lib/guestWishlist.js'
import { clearPendingImport } from '../lib/pendingImport.js'

export const currentUser = ref(null)

function syncTimezoneFromUser(user) {
  if (!user || user.user_metadata?.timezone) return
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (tz) Promise.resolve(sb.auth.updateUser({ data: { timezone: tz } })).catch(() => {})
  } catch { /* best-effort metadata sync */ }
}

async function syncLocaleFromUser(user) {
  const storedLocale = user?.user_metadata?.locale
  if (storedLocale && ['en', 'es'].includes(storedLocale)) {
    // User already has a saved locale in their profile — use it
    const { setLocale } = useI18n()
    setLocale(storedLocale)
  } else {
    // No locale in user metadata yet — detect and save it
    await detectLocale()   // browser-language only; no network call
    const detectedLocale = storage.get('dj_locale')
    if (detectedLocale && ['en', 'es'].includes(detectedLocale)) {
      sb.auth.updateUser({ data: { locale: detectedLocale } })
    }
  }
}

export function useAuth() {
  async function signIn(email, password) {
    const { data, error } = await withTimeout(sb.auth.signInWithPassword({ email: String(email || '').trim(), password }))
    if (error) throw error
    currentUser.value = data.user
    syncTimezoneFromUser(data.user)
    await syncLocaleFromUser(data.user)
    return data.user
  }

  async function signUp(email, password) {
    // Send the confirmation link straight into the app, not the landing page.
    const { data, error } = await withTimeout(sb.auth.signUp({
      email: String(email || '').trim(), password,
      options: { emailRedirectTo: appUrl('app') },
    }))
    if (error) throw error
    if (data.user && data.session) {
      currentUser.value = data.user
      // New user — detect locale from the browser language and persist to their profile
      await detectLocale()
      const detectedLocale = storage.get('dj_locale')
      if (detectedLocale && ['en', 'es'].includes(detectedLocale)) {
        sb.auth.updateUser({ data: { locale: detectedLocale } })
      }
    }
    return data
  }

  async function resendConfirmation(email) {
    const { error } = await withTimeout(sb.auth.resend({
      type: 'signup', email: String(email || '').trim(),
      options: { emailRedirectTo: appUrl('app') },
    }))
    if (error) throw error
  }

  async function signOut() {
    await sb.auth.signOut()
    currentUser.value = null
    // Don't leave private tasting drafts, a guest wishlist, or a pending
    // share import behind on a shared device for the next account.
    storage.removeByPrefix('dram-draft-')
    guestClear()
    clearPendingImport()
  }

  async function forgotPassword(email) {
    const { error } = await withTimeout(sb.auth.resetPasswordForEmail(String(email || '').trim(), {
      redirectTo: appUrl('?recovery=1'),
    }))
    if (error) throw error
  }

  async function updatePassword(password) {
    const { error } = await withTimeout(sb.auth.updateUser({ password }))
    if (error) throw error
  }

  async function getSession() {
    let session = null
    try {
      const result = await withTimeout(sb.auth.getSession(), 15000)
      session = result.data?.session ?? null
      if (result.error) console.error('getSession failed:', result.error.message)
    } catch (e) {
      console.error('getSession failed:', e.message)
      return null
    }
    if (session) {
      currentUser.value = session.user
      syncTimezoneFromUser(session.user)
      await syncLocaleFromUser(session.user)
    }
    return session
  }

  return { currentUser, signIn, signUp, resendConfirmation, signOut, forgotPassword, updatePassword, getSession }
}