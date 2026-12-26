<template>
  <div v-if="visible" class="first-run-checklist" role="region" :aria-label="t.firstRunTitle">
    <div class="checklist-header">
      <span class="checklist-title">{{ t.firstRunTitle }}</span>
      <button class="checklist-close" :aria-label="t.close" @click="dismiss"><XIcon :size="14" /></button>
    </div>

    <ol class="checklist-steps">
      <li
        v-for="(step, index) in steps"
        :key="step.id"
        class="checklist-step"
        :class="{ 'checklist-step--done': isDone[step.id] }"
      >
        <span class="checklist-step-number">{{ index + 1 }}</span>
        <div class="checklist-step-body">
          <span class="checklist-step-text">{{ step.text }}</span>
          <button
            v-if="!isDone[step.id]"
            class="checklist-step-cta"
            :aria-label="step.ariaLabel"
            @click="step.run()"
          >
            {{ step.cta }}
          </button>
          <span v-else class="checklist-step-done">{{ t.done }}</span>
        </div>
      </li>
    </ol>

    <div class="checklist-footer">
      <button class="checklist-dismiss" @click="dismiss">{{ t.checklistDismiss }}</button>
    </div>
  </div>
</template>

<script setup>
// Steps are ticked from real data, not from clicking the button.
import { ref, computed, watch } from 'vue'
import { X as XIcon } from 'lucide-vue-next'
import { storage } from '../lib/storage.js'
import { useI18n } from '../composables/useI18n.js'
import { journal, wishlist } from '../composables/useWhiskies.js'
import { track } from '../lib/analytics.js'

const { t } = useI18n()
const dismissed = ref(storage.get('dj_checklist_dismissed') === '1')
// Only people who started with a near-empty journal ever see the list.
const started = ref(storage.get('dj_checklist_started') === '1')

const isDone = computed(() => ({
  add: journal.value.length > 0,
  rate: journal.value.some(w => w.rating),
  share: wishlist.value.length > 0 || storage.get('dj_has_shared') === '1',
}))

const openFirst = () => window.dispatchEvent(new CustomEvent('dj:open-whisky', { detail: { id: journal.value[0]?.id } }))
const openAdd = () => window.dispatchEvent(new CustomEvent('dj:open-add'))

const steps = computed(() => [
  { id: 'add', text: t.value.firstRunStepAdd, cta: t.value.firstRunCtaAdd, ariaLabel: t.value.firstRunAriaAdd, run: openAdd },
  { id: 'rate', text: t.value.firstRunStepRate, cta: t.value.firstRunCtaRate, ariaLabel: t.value.firstRunAriaRate, run: journal.value.length ? openFirst : openAdd },
  { id: 'share', text: t.value.firstRunStepShare, cta: t.value.firstRunCtaShare, ariaLabel: t.value.firstRunAriaShare, run: journal.value.length ? openFirst : openAdd },
])

const allDone = computed(() => Object.values(isDone.value).every(Boolean))
const visible = computed(() => started.value && !dismissed.value && !allDone.value)

watch(isDone, (now, before) => {
  if (!started.value) {
    if (journal.value.length > 0) return
    started.value = true
    storage.set('dj_checklist_started', '1')
    return
  }
  if (!before || dismissed.value) return
  for (const step of Object.keys(now)) {
    if (now[step] && !before[step]) track('checklist_completed', { step })
  }
}, { immediate: true })

function dismiss() {
  dismissed.value = true
  storage.set('dj_checklist_dismissed', '1')
}
</script>

<style scoped>
.first-run-checklist {
  margin-bottom: 12px;
  border: 0.5px solid var(--border);
  border-radius: 10px;
  background: rgba(200, 130, 42, 0.05);
}
.checklist-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 0.5px solid var(--border);
}
.checklist-title {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--amber);
  font-weight: 600;
}
.checklist-close {
  background: none;
  border: none;
  color: var(--peat-light);
  cursor: pointer;
  padding: 4px;
  line-height: 1;
}
.checklist-close:hover { color: var(--text-primary); }
.checklist-steps {
  list-style: none;
  margin: 0;
  padding: 0 16px 12px;
}
.checklist-step {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
  font-size: 0.82rem;
  color: var(--text-secondary);
}
.checklist-step--done { color: var(--peat-light); }
.checklist-step-number {
  flex-shrink: 0;
  width: 20px; height: 20px;
  border-radius: 50%;
  background: var(--bg-input);
  border: 0.5px solid var(--border-hi);
  color: var(--text-secondary);
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.72rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}
.checklist-step--done .checklist-step-number {
  background: var(--success);
  border-color: var(--success);
  color: var(--on-success);
}
.checklist-step-body { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; }
.checklist-step-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.85;
}
.checklist-step--done .checklist-step-text { opacity: 1; }
.checklist-step-cta {
  background: none;
  border: 0.5px solid var(--amber);
  color: var(--amber-light);
  border-radius: 6px;
  padding: 3px 10px;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  font-family: 'JetBrains Mono', monospace;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.checklist-step-cta:hover { background: var(--amber); color: var(--on-amber); }
.checklist-step-done {
  font-size: 0.72rem;
  color: var(--success);
  font-weight: 600;
}
.checklist-footer {
  padding: 8px 16px 12px;
  border-top: 0.5px solid var(--border);
  display: flex;
  justify-content: flex-end;
}
.checklist-dismiss {
  background: none;
  border: none;
  color: var(--peat-light);
  font-size: 0.78rem;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
}
.checklist-dismiss:hover { color: var(--text-primary); }
</style>
