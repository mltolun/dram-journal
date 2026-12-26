<template>
  <section v-if="suggestions.length" class="suggest" :aria-label="t.peopleYouMightKnow">
    <div class="suggest-title">{{ t.peopleYouMightKnow }}</div>
    <div v-for="m in suggestions" :key="m.user_id" class="suggest-row">
      <span class="suggest-name">{{ m.display_name }}</span>
      <button type="button" class="suggest-btn" :disabled="sent.has(m.user_id)" @click="follow(m)">
        {{ sent.has(m.user_id) ? t.followPending : t.follow }}
      </button>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { useTasteMatches } from '../composables/useTasteMatches.js'
import { useSubscriptions } from '../composables/useSubscriptions.js'
import { useToast } from '../composables/useToast.js'
import { track } from '../lib/analytics.js'

const { t } = useI18n()
const { toast } = useToast()
const { tasteMatches, loadMatches } = useTasteMatches()
const { requestFollowById } = useSubscriptions()
const sent = ref(new Set())
const suggestions = computed(() => (tasteMatches.value || []).filter(m => m.relationship === 'none').slice(0, 3))

async function follow(m) {
  try {
    await requestFollowById(m.user_id, m)
    sent.value = new Set([...sent.value, m.user_id])
    track('follow_suggestion_clicked', {})
  } catch (e) {
    console.error('follow suggestion failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  }
}

onMounted(async () => {
  try { await loadMatches() } catch (e) { console.warn('suggestions unavailable:', e?.message) }
})
</script>

<style scoped>
.suggest { margin: 16px 0; padding: 12px 16px; border: 0.5px solid var(--border); border-radius: 10px; }
.suggest-title { font-size: 0.8rem; font-weight: 600; color: var(--amber-light); margin-bottom: 8px; }
.suggest-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 4px 0; font-size: 0.85rem; }
.suggest-btn { min-height: 36px; padding: 6px 14px; border-radius: 999px; border: 0.5px solid var(--amber); background: none; color: var(--amber-light); font: inherit; font-size: 0.75rem; cursor: pointer; }
.suggest-btn:disabled { opacity: 0.55; cursor: default; }
</style>
