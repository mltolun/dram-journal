<template>
  <div v-if="recsLoading" class="recs-loading" role="status">{{ t.loading }}</div>
  <div v-else-if="recsError" class="recs-error" role="alert">
    {{ t.recsLoadFailed }}
    <button class="recs-retry" type="button" @click="load">{{ t.tryAgain }}</button>
  </div>
  <div v-else-if="visibleRecs.length === 0" class="recs-empty" role="status">{{ t.recsEmpty }}</div>
  <div v-else class="recs-section">

    <div class="recs-header">
      <div class="recs-title"><SparklesIcon :size="13" style="display:inline;vertical-align:middle;margin-right:5px;" />{{ t.recsTitle }}</div>
      <div class="recs-sub">{{ t.recsSub }}</div>
    </div>

    <div class="recs-grid">
      <div v-for="rec in visibleRecs" :key="recKey(rec)" class="wcard rec-card">

        <img v-if="rec.photo_url" :src="rec.photo_url" :alt="rec.name" class="wcard-photo" loading="lazy" decoding="async">

        <div class="wcard-body">
          <div class="wcard-meta-row">
            <span class="wcard-type" :class="`type-${rec.type}`">{{ t.types[rec.type] || rec.type }}</span>
          </div>
          <div class="wcard-distillery">{{ rec.distillery || '—' }}</div>
          <div class="wcard-name">{{ rec.name }}</div>
          <div v-if="rec.age" class="wcard-age">{{ rec.age }}</div>
          <div v-if="rec.price" class="rec-price">{{ rec.price }}</div>

          <div class="wcard-bars">
            <div v-for="a in ATTRS" :key="a" class="bar-row-s">
              <div class="bar-lbl-s">{{ t.attrs[a] }}</div>
              <div class="bar-track-s">
                <div class="bar-fill-s" :style="{ width: (rec[a] || 0) * 20 + '%' }"></div>
              </div>
              <div class="bar-val-s">{{ rec[a] || 0 }}</div>
            </div>
          </div>

          <div v-if="rec.reason" class="rec-reason">{{ rec.reason }}</div>
        </div>

        <div class="wcard-actions">
          <button class="wcard-btn" @click="addToWishlist(rec)" :disabled="addedIds.has(recKey(rec)) || addingIds.has(recKey(rec))" :aria-busy="addingIds.has(recKey(rec))">
            <CheckIcon v-if="addedIds.has(recKey(rec))" :size="11" aria-hidden="true" /><HeartIcon v-else :size="11" aria-hidden="true" /> {{ addedIds.has(recKey(rec)) ? t.added : (addingIds.has(recKey(rec)) ? t.adding : t.addToWishlistBtn) }}
          </button>
          <button class="wcard-btn" @click="dismissRec(rec)" title="Dismissed bottles are not recommended again">{{ t.dismissRecommendation }}</button>
        </div>

      </div>
    </div>

    <div class="recs-footer">{{ t.recsGenerated }} {{ generatedDate }}</div>

  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { sb } from '../lib/supabase.js'
import { currentUser } from '../composables/useAuth.js'
import { useWhiskies } from '../composables/useWhiskies.js'
import { useToast } from '../composables/useToast.js'
import { useI18n } from '../composables/useI18n.js'
import { ATTRS, DEFAULTS } from '../lib/constants.js'
import { Heart as HeartIcon, Check as CheckIcon, Sparkles as SparklesIcon } from 'lucide-vue-next'

const { insertWhisky } = useWhiskies()
const { toast, toastAction } = useToast()
const { t } = useI18n()

const recommendations = ref([])
const generatedAt     = ref(null)
const addedIds        = ref(new Set())
const addingIds       = ref(new Set())
const recsLoading     = ref(true)
const recsError       = ref(false)

const dismissedNames = ref(new Set())
const visibleRecs = computed(() => recommendations.value.filter(r => !dismissedNames.value.has(r.name)))

// Stable identity per recommendation (catalogue id, else name+distillery) —
// keying Added state by list index corrupted it whenever a card was dismissed.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function recKey(rec) {
  return rec?.catalogue_id ? `c:${rec.catalogue_id}` : `n:${String(rec?.name || '').toLowerCase()}|${String(rec?.distillery || '').toLowerCase()}`
}

// Feedback loop: every shown/added/dismissed pick is recorded so the
// weekly job never repeats itself and can measure add-rate.
async function logImpression(rec, action) {
  if (!currentUser.value || !rec?.catalogue_id) return
  // Guard against legacy non-uuid ids: sending one 400s against the uuid
  // column (and spams the console on every wishlist visit).
  if (!UUID_RE.test(String(rec.catalogue_id))) return
  const { error } = await sb.from('rec_impressions').insert({
    user_id: currentUser.value.id,
    catalogue_id: rec.catalogue_id,
    whisky_name: rec.name,
    action,
  })
  if (error) console.error('rec_impressions insert failed:', error.message)
}

function dismissRec(rec) {
  dismissedNames.value = new Set([...dismissedNames.value, rec.name])
  logImpression(rec, 'dismissed_other')
  toastAction(t.value.dismissRecommendation, {
    actionLabel: t.value.undo,
    onAction: () => {
      const next = new Set(dismissedNames.value)
      next.delete(rec.name)
      dismissedNames.value = next
    },
  })
}

const generatedDate = computed(() => {
  if (!generatedAt.value) return ''
  return new Date(generatedAt.value).toLocaleDateString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric'
  })
})

async function load() {
  recsLoading.value = true
  recsError.value = false
  try {
    if (!currentUser.value) return
    const { data, error } = await sb
      .from('recommendations')
      .select('payload, generated_at')
      .eq('user_id', currentUser.value.id)
      .maybeSingle()

    if (error) throw error
    if (data) {
      recommendations.value = data.payload ?? []
      generatedAt.value     = data.generated_at
      for (const rec of recommendations.value) logImpression(rec, 'shown')
    }
  } catch (e) {
    console.error('recommendations load failed:', e)
    recsError.value = true
  } finally {
    recsLoading.value = false
  }
}

onMounted(load)

async function addToWishlist(rec) {
  const key = recKey(rec)
  if (addingIds.value.has(key) || addedIds.value.has(key)) return
  addingIds.value = new Set([...addingIds.value, key])
  try {
    // Use catalogue_id + photo_url already enriched by the generate script.
    // Only fall back to a live lookup when the payload is missing them (e.g.
    // recommendations generated before the enrichment step was added).
    let catalogueId = rec.catalogue_id ?? null
    let photoUrl    = rec.photo_url    ?? null

    if (!catalogueId) {
      const { data, error: lookupErr } = await sb
        .from('catalogue')
        .select('id, photo_url')
        .ilike('name', rec.name.trim())
        .eq('distillery', rec.distillery || '')
        .maybeSingle()
      if (lookupErr) console.error('recommendation catalogue lookup failed:', lookupErr.message)
      catalogueId = data?.id        ?? null
      photoUrl    = data?.photo_url ?? null
    }

    await insertWhisky({
      id:           Date.now(),
      name:         rec.name,
      distillery:   rec.distillery || '',
      origin:       rec.origin     || '',
      type:         rec.type       || 'other',
      age:          rec.age        || '',
      price:        rec.price      || '',
      notes:        rec.reason     || '',
      photo_url:    photoUrl,
      catalogue_id: catalogueId,
      list:         'wishlist',
      ...Object.fromEntries(ATTRS.map(a => [a, rec[a] ?? DEFAULTS[a]])),
    })
    addedIds.value = new Set([...addedIds.value, key])
    logImpression({ ...rec, catalogue_id: catalogueId }, 'added')
    toast(t.value.whiskyAdded(rec.name))
  } catch (e) {
    console.error('add recommendation to wishlist failed:', e)
    if (e?.code === 'already-exists') addedIds.value = new Set([...addedIds.value, key])
    toast('⚠ ' + (e?.code === 'already-exists' ? t.value.alreadyInCollection : t.value.actionFailed))
  } finally {
    addingIds.value = new Set([...addingIds.value].filter(i => i !== key))
  }
}
</script>

<style scoped>
 .recs-empty { font-size: 0.85rem; line-height: 1.55; color: var(--text-secondary); border: 0.5px dashed var(--border); border-radius: var(--radius-md, 10px); padding: 16px; margin-bottom: 1rem; }
.recs-empty-text { font-size: 0.85rem; line-height: 1.5; color: var(--peat-light); }
/* Single-column layouts: a swipeable row above the wishlist instead of a tall stack below it. */
@media (max-width: 1100px) {
  .recs-section:not(.recs-empty) .recs-grid {
    flex-direction: row !important;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    -webkit-overflow-scrolling: touch;
    padding-bottom: 8px;
  }
  .rec-card { flex: 0 0 min(250px, 74vw); scroll-snap-align: start; }
  .recs-footer { margin-bottom: 1rem; }
}
.recs-section {
  padding: 0;
}
.recs-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.recs-header {
  margin-bottom: 1rem;
}
.recs-title {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--amber);
  margin-bottom: 4px;
}
.recs-sub {
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  color: var(--peat-light);
  font-style: italic;
}
.rec-card {
  background: rgba(200, 130, 42, 0.07) !important;
  border-color: var(--border-hi) !important;
}
.rec-card:hover {
  background: rgba(200, 130, 42, 0.12) !important;
  border-color: var(--amber) !important;
}
.rec-price {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--amber-light);
  margin-top: 2px;
}
.rec-reason {
  font-family: 'Inter', sans-serif;
  font-size:0.75rem;
  color: var(--peat-light);
  font-style: italic;
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.recs-loading, .recs-error {
  font-size: 0.75rem;
  color: var(--peat-light);
  padding: 1rem 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: flex-start;
}
.recs-error { color: var(--danger); }
.recs-retry {
  background: none;
  border: 0.5px solid var(--border-hi);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 0.75rem;
  padding: 6px 14px;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
}
.recs-retry:hover { border-color: var(--amber); color: var(--amber-light); }
.recs-footer {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  color: var(--peat-light);
  text-align: right;
  padding: 0.5rem 0;
}

</style>