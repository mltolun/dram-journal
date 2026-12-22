<template>
  <section v-if="visible" class="bk-section">
    <div class="bk-label">{{ heading }}</div>
    <template v-if="discoveryMode === 'private'">
      <p class="bk-opt-in">{{ isWishlist ? t.tasteBottleOptInWishlist : t.tasteBottleOptInJournal }}</p>
      <button type="button" class="bk-btn" @click="requestTasteDiscovery">{{ t.tasteEnableDiscovery }}</button>
    </template>
    <template v-else>
      <div v-if="loading" class="bk-state" role="status">{{ t.loading }}</div>
      <div v-else-if="!rows.length" class="bk-state">{{ t.tasteNoMatchesYet }}</div>
      <ul v-else class="bk-list">
        <li v-for="row in rows" :key="row.user_id" class="bk-row">
          <span class="bk-avatar" aria-hidden="true">{{ initials(displayLabel(row)) }}</span>
          <span class="bk-main">
            <span class="bk-name">{{ displayLabel(row) }}</span>
            <span class="bk-sub">
              {{ rowKind(row) }}
              <template v-if="row.their_rating"> · {{ t.tasteTheirRating(row.their_rating) }}</template>
            </span>
          </span>
          <button type="button" class="bk-btn" @click="selected = row">{{ t.tastePreviewPalate }}</button>
        </li>
      </ul>

      <TastePalatePreview
        v-if="selected"
        :candidate-id="selected.user_id"
        :match="selected"
        @close="selected = null"
      />
    </template>
  </section>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { useTasteMatches } from '../composables/useTasteMatches.js'
import { displayLabel, initials, kindLabelKey, matchKind } from '../lib/tasteMatches.js'
import TastePalatePreview from './TastePalatePreview.vue'

const props = defineProps({
  whisky: { type: Object, required: true },
})

const { t } = useI18n()
const { loadBottleKindred, discoveryMode } = useTasteMatches()

const rows = ref([])
const loading = ref(false)
const selected = ref(null)
const isWishlist = computed(() => (props.whisky.list || 'journal') === 'wishlist')
const visible = computed(() => isWishlist.value || Number(props.whisky.rating || 0) >= 4)
const heading = computed(() => {
  if (discoveryMode.value === 'private') return t.value.tasteTwinsTitle
  return isWishlist.value
    ? t.value.tasteAlsoHunting(rows.value.length || 0)
    : t.value.tasteAlsoLovedBy(rows.value.length || 0)
})

function requestTasteDiscovery() {
  window.dispatchEvent(new Event('dj:open-friends'))
}

function rowKind(row) {
  return t.value[kindLabelKey(matchKind(row))] || ''
}

onMounted(async () => {
  if (!visible.value) return
  loading.value = true
  try {
    rows.value = await loadBottleKindred({
      catalogueId: props.whisky.catalogue_id || null,
      name: props.whisky.name || null,
      distillery: props.whisky.distillery || '',
      list: isWishlist.value ? 'wishlist' : 'journal',
    })
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.bk-section { margin-top: 18px; padding-top: 14px; border-top: 0.5px solid var(--border); }
.bk-label { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--amber); margin-bottom: 10px; }
.bk-state { color: var(--peat-light); font-style: italic; font-size: 0.82rem; padding: 6px 0; }
.bk-opt-in { color: var(--text-secondary); font-size: 0.84rem; line-height: 1.55; margin: 0 0 10px; }
.bk-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.bk-row {
  display: flex; align-items: center; gap: 10px; padding: 10px 12px;
  border: 0.5px solid var(--border-hi); border-radius: 12px; background: rgba(200,130,42,0.05);
}
.bk-avatar { width: 34px; height: 34px; border-radius: 50%; flex: 0 0 auto; display: flex; align-items: center; justify-content: center; background: rgba(200,130,42,0.16); color: var(--amber-light); font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; font-weight: 600; }
.bk-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.bk-name { font-weight: 600; font-size: 0.88rem; color: var(--text-primary); }
.bk-sub { font-size: 0.75rem; color: var(--peat-light); }
.bk-btn { font: inherit; font-size: 0.75rem; font-weight: 600; cursor: pointer; padding: 6px 12px; border-radius: 999px; border: 0.5px solid var(--border-hi); background: none; color: var(--amber-light); white-space: nowrap; }
.bk-btn:hover { border-color: var(--amber); }
</style>
