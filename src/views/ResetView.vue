<template>
  <div style="position:fixed;inset:0;background:var(--peat);display:flex;align-items:center;justify-content:center;z-index:500;">
    <div class="auth-box">
      <div class="auth-logo">The <span>Dram</span> Journal</div>
      <div class="auth-tagline">{{ t.resetTitle }}</div>
      <div v-if="checking" class="auth-msg" role="status" style="text-align:center;color:var(--peat-light)">{{ t.loading }}</div>
      <template v-else>
        <div v-if="noSession" class="auth-msg auth-error" role="alert">{{ t.resetNoSession }}</div>
        <div v-if="error" class="auth-msg auth-error" role="alert">{{ error }}</div>
        <div v-if="success" class="auth-msg auth-success" role="status">{{ success }}</div>
        <template v-if="!noSession">
          <div class="form-row">
            <label for="reset-pass">{{ t.newPassword }}</label>
            <div class="auth-pw-wrap">
              <input id="reset-pass" :type="showPassword ? 'text' : 'password'" v-model="pass" placeholder="········" autocomplete="new-password" :disabled="saving" aria-describedby="reset-pass-hint" @keydown.enter.prevent="submit">
              <button type="button" class="auth-pw-toggle" :aria-label="showPassword ? t.hidePassword : t.showPassword" :aria-pressed="showPassword" @click="showPassword = !showPassword">
                <EyeOffIcon v-if="showPassword" :size="16" aria-hidden="true" /><EyeIcon v-else :size="16" aria-hidden="true" />
              </button>
            </div>
            <div id="reset-pass-hint" class="auth-hint" :class="{ ok: pass.length >= MIN_PASSWORD_LENGTH }">{{ t.passwordHint(MIN_PASSWORD_LENGTH) }}</div>
          </div>
          <div class="form-row">
            <label for="reset-pass2">{{ t.confirmNewPassword }}</label>
            <input id="reset-pass2" :type="showPassword ? 'text' : 'password'" v-model="pass2" placeholder="········" autocomplete="new-password" :disabled="saving" @keydown.enter.prevent="submit">
          </div>
          <button class="btn-auth" :disabled="saving" :aria-busy="saving" @click="submit">
            {{ saving ? t.savingPassword : t.saveNewPassword }}
          </button>
        </template>
        <button v-else class="btn-auth" @click="router.push('/app')">{{ t.signIn }}</button>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { Eye as EyeIcon, EyeOff as EyeOffIcon } from 'lucide-vue-next'
import { useAuth } from '../composables/useAuth.js'
import { MIN_PASSWORD_LENGTH } from '../lib/constants.js'
import { useI18n } from '../composables/useI18n.js'

const { updatePassword, getSession } = useAuth()
const { t } = useI18n()
const router = useRouter()

const pass   = ref('')
const pass2  = ref('')
const saving = ref(false)
const error  = ref('')
const success= ref('')
const noSession = ref(false)
const checking = ref(true)
const showPassword = ref(false)
let redirectTimer = null

onMounted(async () => {
  // The link's session is only known after this resolves — show the loading
  // state instead of an editable form that fails if submitted too early.
  try {
    const session = await getSession()
    if (!session) noSession.value = true
  } finally {
    checking.value = false
  }
})

onBeforeUnmount(() => { clearTimeout(redirectTimer) })

async function submit() {
  if (saving.value) return
  error.value = ''; success.value = ''
  if (!pass.value || pass.value.length < MIN_PASSWORD_LENGTH) { error.value = t.value.passwordTooShort; return }
  if (pass.value !== pass2.value) { error.value = t.value.passwordsNoMatch; return }
  saving.value = true
  try {
    await updatePassword(pass.value)
    success.value = t.value.passwordUpdated
    // getSession() resolves with null on error instead of throwing, so check
    // the result: only navigate when the session is really there.
    const session = await getSession()
    if (session) {
      redirectTimer = setTimeout(() => router.push('/app'), 1200)
    } else {
      saving.value = false
      error.value = t.value.resetRedirectFailed
      success.value = ''
    }
  } catch (e) {
    console.error('Password update failed:', e)
    error.value = t.value.passwordUpdateFailed
    saving.value = false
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
.auth-hint { font-size: 0.72rem; color: var(--peat-light); margin-top: 6px; }
.auth-hint.ok { color: var(--success-soft); }
</style>
