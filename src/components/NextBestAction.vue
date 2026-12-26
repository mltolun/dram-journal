<template>
  <div v-if="visible" class="next-best-action" role="region" :aria-label="t.nextBestActionTitle">
    <span class="nba-icon" aria-hidden="true"><SparklesIcon :size="14" /></span>
    <div class="nba-body">
      <div class="nba-title">{{ t.nextBestActionTitle }}</div>
      <div class="nba-text">{{ actionText }}</div>
    </div>
    <button type="button" class="nba-cta" @click="onAct">{{ ctaLabel }}</button>
    <button type="button" class="nba-close" :aria-label="t.close" @click="dismiss"><XIcon :size="14" /></button>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { Sparkles as SparklesIcon, X as XIcon } from 'lucide-vue-next'
import { storage } from '../lib/storage.js'
import { track } from '../lib/analytics.js'
import { useI18n } from '../composables/useI18n.js'
import { useNextBestAction } from '../composables/useNextBestAction.js'
import { inboxOpen, subsOpen } from '../composables/usePanels.js'

const KEY = 'dj_next_best_action_dismissed'
function readSession() {
  try { return sessionStorage.getItem(KEY) === '1' } catch { return false }
}
const { t } = useI18n()
const { action } = useNextBestAction()

const dismissed = ref(readSession())
const shown = ref(false)

const visible = computed(() => action.value !== null && !dismissed.value)

// Track the card once, when it first appears.
watch(visible, (v) => {
  if (v && !shown.value) {
    shown.value = true
    track('next_best_action_shown', { action: action.value.id })
  }
}, { immediate: true })

const actionText = computed(() => {
  const a = action.value
  if (!a) return ''
  if (a.id === 'log') return t.value.nextBestActionActionLog
  if (a.id === 'rate') return `${t.value.nextBestActionActionRate} — ${a.whisky.name}`
  if (a.id === 'journal') return `${t.value.nextBestActionActionJournal} — ${a.whisky.name}`
  if (a.id === 'publish') return t.value.nextBestActionActionPublish
  return t.value.nextBestActionActionFollow
})

const ctaLabel = computed(() => {
  switch (action.value?.id) {
    case 'log': return t.value.nextBestActionCtaLog
    case 'rate': return t.value.nextBestActionCtaRate
    case 'journal': return t.value.nextBestActionCtaJournal
    case 'follow': return t.value.nextBestActionCtaFollow
    case 'publish': return t.value.nextBestActionCtaPublish
  }
})

function dismiss() {
  if (action.value?.id === 'publish') storage.set('dj_publish_prompted', '1')
  dismissed.value = true
  try { sessionStorage.setItem(KEY, '1') } catch { /* ignore */ }
}

function onAct() {
  const a = action.value
  if (!a) return
  track('next_best_action_acted', { action: a.id })
  if (a.id === 'log') {
    window.dispatchEvent(new CustomEvent('dj:open-add'))
  } else if (a.id === 'follow') {
    inboxOpen.value = true
  } else if (a.id === 'publish') {
    subsOpen.value = true
  } else {
    window.dispatchEvent(new CustomEvent('dj:open-whisky', { detail: { id: a.whisky.id } }))
  }
  dismiss()
}
</script>

<style scoped>
.next-best-action {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  padding: 12px 16px;
  border: 0.5px solid var(--border-hi);
  border-radius: 10px;
  background: rgba(200, 130, 42, 0.05);
}
.nba-icon {
  flex-shrink: 0;
  width: 32px; height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(200, 130, 42, 0.16);
  color: var(--amber-light);
}
.nba-body { flex: 1; min-width: 0; }
.nba-title {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--amber);
  font-weight: 600;
}
.nba-text {
  margin-top: 2px;
  font-size: 0.85rem;
  color: var(--text-secondary);
  line-height: 1.4;
}
.nba-cta {
  flex-shrink: 0;
  min-height: 36px;
  padding: 6px 14px;
  border-radius: 999px;
  border: 0.5px solid var(--amber);
  background: var(--amber);
  color: var(--on-amber);
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.nba-cta:hover { background: var(--amber-light); }
.nba-close {
  min-width: 32px;
  min-height: 32px;
  flex-shrink: 0;
  background: none;
  border: none;
  color: var(--peat-light);
  cursor: pointer;
  padding: 4px;
  line-height: 1;
}
.nba-close:hover { color: var(--text-primary); }
</style>
