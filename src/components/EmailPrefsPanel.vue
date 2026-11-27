<template>
  <div class="modal-backdrop open" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.emailPrefsTitle" @click.self="$emit('close')">
    <div class="modal modal--xs">
      <div class="modal-header">
        <div class="modal-title">{{ t.emailPrefsTitle }}</div>
        <button class="modal-close" :aria-label="t.close" @click="$emit('close')"><XIcon :size="14" aria-hidden="true" /></button>
      </div>

      <div class="ep-body">
        <p class="ep-intro">{{ t.emailPrefsIntro(currentUser?.email || '') }}</p>

        <label v-for="k in EMAIL_PREF_KEYS" :key="k" class="ep-row">
          <input type="checkbox" v-model="prefs[k]" :disabled="saving">
          <span class="ep-text">
            <span class="ep-name">{{ t.emailPrefs[k].name }}</span>
            <span class="ep-desc">{{ t.emailPrefs[k].desc }}</span>
          </span>
        </label>

        <button type="button" class="ep-all-off" :disabled="saving || allOff" @click="turnAllOff">{{ t.emailPrefsAllOff }}</button>
        <p class="ep-note">{{ t.emailPrefsNote }}</p>
        <div v-if="error" class="ep-error" role="alert">{{ t.actionFailed }}</div>
      </div>

      <div class="modal-actions">
        <button class="btn-save" :disabled="saving" @click="save">
          <CheckIcon v-if="!saving" :size="14" aria-hidden="true" /> {{ saving ? t.saving : t.saveChanges }}
        </button>
        <button class="btn-cancel" @click="$emit('close')">{{ t.cancel }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { X as XIcon, Check as CheckIcon } from 'lucide-vue-next'
import { sb } from '../lib/supabase.js'
import { currentUser } from '../composables/useAuth.js'
import { useI18n } from '../composables/useI18n.js'
import { useDialog } from '../composables/useDialog.js'
import { useToast } from '../composables/useToast.js'
import { EMAIL_PREF_KEYS, readEmailPrefs } from '../lib/emailPrefs.js'

const emit = defineEmits(['close'])
const { t } = useI18n()
const { toast } = useToast()
const rootEl = ref(null)
useDialog(rootEl, { onClose: () => emit('close') })

const prefs  = reactive(readEmailPrefs(currentUser.value))
const saving = ref(false)
const error  = ref(false)
const allOff = computed(() => EMAIL_PREF_KEYS.every(k => !prefs[k]))

function turnAllOff() {
  for (const k of EMAIL_PREF_KEYS) prefs[k] = false
}

async function save() {
  saving.value = true
  error.value = false
  try {
    const { data, error: err } = await sb.auth.updateUser({ data: { email_prefs: { ...prefs } } })
    if (err) throw err
    if (data?.user) currentUser.value = data.user
    toast(t.value.emailPrefsSaved)
    emit('close')
  } catch (e) {
    console.error('Could not save e-mail preferences:', e)
    error.value = true
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.ep-body { padding: 16px 20px 4px; }
.ep-intro { font-size: 0.85rem; line-height: 1.5; color: var(--text-secondary); margin-bottom: 12px; }
.ep-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 0;
  border-top: 0.5px solid var(--border);
  cursor: pointer;
}
.ep-row input { width: 20px; height: 20px; margin-top: 2px; accent-color: var(--amber); flex-shrink: 0; }
.ep-text { display: flex; flex-direction: column; gap: 2px; }
.ep-name { font-size: 0.9rem; font-weight: 600; color: var(--text-primary); }
.ep-desc { font-size: 0.78rem; line-height: 1.45; color: var(--peat-light); }
.ep-all-off {
  margin-top: 6px;
  padding: 10px 0;
  background: none;
  border: none;
  color: var(--amber-light);
  font-family: 'Inter', sans-serif;
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
}
.ep-all-off:disabled { opacity: 0.5; cursor: default; }
.ep-note { font-size: 0.75rem; line-height: 1.5; color: var(--peat-light); margin: 4px 0 8px; }
.ep-error { font-size: 0.8rem; color: var(--danger); margin-bottom: 8px; }
</style>
