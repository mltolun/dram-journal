<template>
  <div class="auth-box">
    <div class="auth-logo">The <span>Dram</span> Journal</div>
    <div class="auth-tagline">{{ t.brandSub }}</div>
    <div class="auth-tabs" role="tablist" :aria-label="t.authTabsLabel" @keydown="onTabKeydown">
      <button id="auth-tab-login" class="auth-tab" role="tab" :aria-selected="tab === 'login'" :aria-controls="'auth-tabpanel'" :tabindex="tab === 'login' ? 0 : -1" :class="{ active: tab === 'login' }" @click="tab = 'login'">{{ t.signIn }}</button>
      <button id="auth-tab-register" class="auth-tab" role="tab" :aria-selected="tab === 'register'" :aria-controls="'auth-tabpanel'" :tabindex="tab === 'register' ? 0 : -1" :class="{ active: tab === 'register' }" @click="tab = 'register'">{{ t.register }}</button>
    </div>
    <div v-if="error"   class="auth-msg auth-error" role="alert">{{ error }}</div>
    <div v-if="success" class="auth-msg auth-success" role="status">{{ success }}</div>
    <div id="auth-tabpanel" role="tabpanel" :aria-labelledby="tab === 'login' ? 'auth-tab-login' : 'auth-tab-register'">
    <div class="form-row">
      <label for="auth-email">{{ t.emailAddress }}</label>
      <input id="auth-email" type="email" v-model="email" placeholder="you@email.com" autocomplete="email" inputmode="email" autocapitalize="off" @keydown.enter="submit">
    </div>
    <div class="form-row">
      <label for="auth-password">{{ t.password }}</label>
      <div class="auth-pw-wrap">
        <input
          id="auth-password"
          :type="showPassword ? 'text' : 'password'"
          v-model="password"
          :autocomplete="tab === 'login' ? 'current-password' : 'new-password'"
          :aria-describedby="tab === 'register' ? 'auth-password-hint' : undefined"
          @keydown.enter="submit"
        >
        <button type="button" class="auth-pw-toggle" :aria-label="showPassword ? t.hidePassword : t.showPassword" :aria-pressed="showPassword" @click="showPassword = !showPassword">
          <EyeOffIcon v-if="showPassword" :size="16" aria-hidden="true" /><EyeIcon v-else :size="16" aria-hidden="true" />
        </button>
      </div>
      <div v-if="tab === 'register'" id="auth-password-hint" class="auth-hint" :class="{ ok: password.length >= MIN_PASSWORD_LENGTH }">
        {{ t.passwordHint(MIN_PASSWORD_LENGTH) }}
      </div>
    </div>
    <button class="btn-auth" :disabled="loading" :aria-busy="loading" @click="submit">
      {{ loading ? (tab === 'login' ? t.signingIn : t.creatingAccount) : (tab === 'login' ? t.signIn : t.createAccount) }}
    </button>
    </div>
    <button v-if="resendEmail || (tab === 'register' && email.trim())" type="button" class="forgot-link auth-resend" :disabled="resending || resent" @click="resend">
      {{ resent ? t.confirmationResent : (resending ? t.sending : t.resendConfirmation) }}
    </button>
    <button v-if="tab === 'login'" type="button" class="forgot-link" :disabled="forgotBusy" :aria-busy="forgotBusy" @click="forgot">{{ t.forgotPassword }}</button>
    <RouterLink to="/" class="forgot-link" style="text-decoration:none;">{{ t.backToJournalBtn }}</RouterLink>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { Eye as EyeIcon, EyeOff as EyeOffIcon } from 'lucide-vue-next'
import { useAuth } from '../composables/useAuth.js'
import { MIN_PASSWORD_LENGTH } from '../lib/constants.js'
import { track } from '../lib/analytics.js'
import { useI18n } from '../composables/useI18n.js'

const props = defineProps({ initialTab: { type: String, default: 'login' } })

const { signIn, signUp, resendConfirmation, forgotPassword } = useAuth()
const { t } = useI18n()

const tab       = ref(props.initialTab)
const email     = ref('')
const password  = ref('')
const showPassword = ref(false)
// Set once we know a confirmation e-mail is outstanding for this address.
const resendEmail = ref('')
const resending   = ref(false)
const resent      = ref(false)
const loading   = ref(false)
const forgotBusy = ref(false)
const error     = ref('')
const success   = ref('')

// A later route-query change (e.g. a redirect to ?auth=register while mounted)
// should still switch the visible tab.
watch(() => props.initialTab, (v) => { if (v === 'login' || v === 'register') tab.value = v })

// WAI-ARIA tabs pattern: Left/Right arrows move between Sign in / Register.
function onTabKeydown(e) {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
  e.preventDefault()
  tab.value = tab.value === 'login' ? 'register' : 'login'
  document.getElementById(tab.value === 'login' ? 'auth-tab-login' : 'auth-tab-register')?.focus()
}

// Map raw Supabase auth errors to friendly, translated messages
function friendlyAuthError(e) {
  const msg = String(e?.message || '')
  const lower = msg.toLowerCase()
  if (lower.includes('invalid login credentials')) return t.value.invalidCredentials
  if (lower.includes('email not confirmed')) return t.value.emailNotConfirmed
  if (lower.includes('already registered') || lower.includes('already been registered')) return t.value.userAlreadyRegistered
  if (lower.includes('rate limit')) return t.value.tooManyAttempts
  if (lower.includes('password should be at least')) return t.value.passwordTooShort
  if (lower.includes('unable to validate email') || lower.includes('invalid email')) return t.value.invalidEmail
  if (e?.code === 'timeout' || lower.includes('timed out')) return t.value.requestTimedOut
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network request failed')) return t.value.networkError
  console.error('Auth error:', e)
  return msg || t.value.genericError
}

async function submit() {
  if (loading.value) return
  error.value = ''; success.value = ''
  const addr = email.value.trim()
  if (!addr || !password.value) { error.value = t.value.fillAllFields; return }
  if (tab.value === 'register' && password.value.length < MIN_PASSWORD_LENGTH) { error.value = t.value.passwordTooShort; return }
  loading.value = true
  try {
    // The journal itself is loaded by AppView once currentUser is set.
    if (tab.value === 'login') {
      track('auth_submit', { tab: 'login', result: 'attempt' })
      await signIn(addr, password.value)
    } else {
      const data = await signUp(addr, password.value)
      if (!(data.user && data.session)) {
        // Email confirmation required — guide the user to their inbox, then to login
        success.value = t.value.accountCreatedFor(addr)
        resendEmail.value = addr
        resent.value = false
        track('email_confirm_required', {})
        password.value = ''
        showPassword.value = false
        tab.value = 'login'
      }
    }
  } catch (e) {
    if (String(e?.message || '').toLowerCase().includes('email not confirmed')) {
      resendEmail.value = addr
      resent.value = false
    }
    error.value = friendlyAuthError(e)
    track('auth_submit', { tab: tab.value, result: 'error' })
  } finally {
    loading.value = false
  }
}

async function resend() {
  const addr = (resendEmail.value || email.value).trim()
  if (!addr || resending.value || resent.value) return
  resending.value = true
  error.value = ''
  try {
    await resendConfirmation(addr)
    resendEmail.value = addr
    resent.value = true
    track('confirmation_resent', {})
  } catch (e) {
    error.value = friendlyAuthError(e)
  } finally {
    resending.value = false
  }
}

async function forgot() {
  if (forgotBusy.value) return
  const addr = email.value.trim()
  if (!addr) { error.value = t.value.enterEmailFirst; return }
  error.value = ''
  forgotBusy.value = true
  try {
    await forgotPassword(addr)
    success.value = t.value.passwordResetSent
  } catch (e) {
    error.value = friendlyAuthError(e)
  } finally {
    forgotBusy.value = false
  }
}
</script>

<style scoped>
.auth-pw-wrap { position: relative; }
.auth-pw-wrap input { padding-right: 44px; }
.auth-pw-toggle {
  position: absolute; top: 0; right: 0; bottom: 0;
  width: 44px;
  display: flex; align-items: center; justify-content: center;
  background: none; border: none; cursor: pointer;
  color: var(--peat-light);
}
.auth-pw-toggle:hover { color: var(--text-primary); }
.auth-hint { font-size: 0.72rem; color: var(--peat-light); margin-top: 6px; }
.auth-hint.ok { color: var(--success-soft); }
.auth-resend { color: var(--amber-light); font-weight: 500; }
.auth-resend:disabled { cursor: default; opacity: 0.7; }
</style>
