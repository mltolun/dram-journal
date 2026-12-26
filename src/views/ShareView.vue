<template>
  <div v-if="loading" class="share-error" role="status">
    <div class="share-loading-brand">The <span>Dram</span> Journal</div>
    <div class="share-error-icon"><GlassWaterIcon :size="36" /></div>
    <div class="share-error-txt">{{ t.loading }}</div>
  </div>

  <main v-else-if="loadError || !whisky" class="share-error">
    <div class="share-error-icon"><GlassWaterIcon :size="36" /></div>
    <div class="share-error-txt">{{ loadError ? t.shareLoadFailed : t.dramNotFound }}</div>
    <button v-if="loadError" class="btn-retry" @click="load">{{ t.tryAgain }}</button>
    <RouterLink to="/" class="share-back-link">{{ t.backToJournal }}</RouterLink>
  </main>

  <main v-else>
    <!-- Brand header -->
    <div class="share-brand-bar">
      <RouterLink :to="currentUser ? '/app' : '/'" class="share-brand-link">The <span>Dram</span> Journal</RouterLink>
      <RouterLink v-if="!currentUser" :to="{ path: '/app', query: { auth: 'register' } }" class="share-brand-cta" @click="rememberShare">{{ t.shareJoinCta }}</RouterLink>
    </div>

    <div class="share-container">
      <!-- Title -->
      <div class="share-title-bar">
        <div class="share-whisky-name">{{ whisky.name }}</div>
        <div class="share-meta">
          <span class="cm-badge" :style="typeBadgeStyle[whisky.type] || typeBadgeStyle.other">{{ t.types[whisky.type] }}</span>
          <span v-if="whisky.distillery" class="share-distillery">{{ whisky.distillery }}</span>
          <span v-if="whisky.origin" class="share-distillery" style="opacity:0.5">· {{ whisky.origin }}</span>
          <span v-if="whisky.rating > 0" class="share-rating" role="img" :aria-label="t.ratingXof5(whisky.rating)">
            <StarIcon v-for="n in 5" :key="n" :size="14" aria-hidden="true" :class="n <= whisky.rating ? 'share-star-on' : 'share-star-off'" />
          </span>
        </div>
      </div>

      <!-- Three-column layout: photo | details | flavour profile -->
      <div class="share-three-col">
        <!-- Col 1: Photo -->
        <div v-if="whisky.photo_url" class="share-col-photo">
          <div class="share-photo-wrap">
            <img :src="whisky.photo_url" :alt="whisky.name" class="share-photo">
          </div>
        </div>

        <!-- Col 2: Details -->
        <div class="share-col-details">
          <div class="share-section-lbl">{{ t.details }}</div>
          <template v-for="d in details" :key="d.label">
            <div class="share-detail-row">
              <span class="share-detail-lbl">{{ d.label }}</span>
              <span class="share-detail-val">{{ d.val }}</span>
            </div>
          </template>
          <template v-if="whisky.notes">
            <div class="share-section-lbl" style="margin-top:1.2rem">{{ t.notes }}</div>
            <div class="share-notes-box">{{ whisky.notes }}</div>
          </template>
        </div>

        <!-- Col 3: Flavour profile -->
        <div class="share-col-flavour">
          <div class="share-section-lbl">{{ t.flavourProfileSection }}</div>
          <div class="share-bars">
            <div v-for="a in ATTRS" :key="a" class="share-bar-row">
              <div class="share-bar-lbl">{{ t.attrs[a] }}</div>
              <div class="share-track"><div class="share-fill" :style="{ width: (whisky[a] || 0) * 20 + '%' }"></div></div>
              <div class="share-val">{{ whisky[a] || 0 }}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- Actions -->
      <div v-if="currentUser" class="share-actions">
        <button class="btn-t btn-primary" :disabled="importing || alreadyHave" @click="doImport">
          {{ alreadyHave ? t.alreadyInCollection : (importing ? t.importing : t.addToMyWishlist) }}
        </button>
        <RouterLink to="/app" class="btn-t btn-outline" style="text-decoration:none;">{{ t.backToJournalBtn }}</RouterLink>
      </div>

      <!-- Logged-out visitors: say what this is and offer a way in -->
      <div v-else class="share-join">
        <div class="share-join-title">{{ t.shareJoinTitle }}</div>
        <p class="share-join-text">{{ t.shareJoinText }}</p>
        <div class="share-join-actions">
          <RouterLink :to="{ path: '/app', query: { auth: 'register' } }" class="share-join-primary" @click="rememberShare">{{ t.shareJoinCta }}</RouterLink>
          <button type="button" class="share-join-secondary" :disabled="guestSaved" @click="guestSaveDram">{{ guestSaved ? t.guestSaved : t.addToMyWishlist }}</button>
          <RouterLink :to="{ path: '/app', query: { auth: 'login' } }" class="share-join-secondary" @click="rememberShare">{{ t.signInToImport }}</RouterLink>
        </div>
        <div class="share-join-note">{{ t.shareJoinNote }}</div>
      </div>
    </div>
  </main>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { GlassWater as GlassWaterIcon, Star as StarIcon } from 'lucide-vue-next'
import { sb } from '../lib/supabase.js'
import { currentUser, useAuth } from '../composables/useAuth.js'
import { useWhiskies, whiskies } from '../composables/useWhiskies.js'
import { useToast } from '../composables/useToast.js'
import { useI18n } from '../composables/useI18n.js'
import { ATTRS, TYPE_BADGE_STYLE } from '../lib/constants.js'
import { pickImportFields, sanitizePhoto } from '../lib/shareImport.js'
import { useNoindex } from '../composables/useNoindex.js'
import { guestAdd, guestHas } from '../lib/guestWishlist.js'
import { track } from '../lib/analytics.js'
import { setPendingImport } from '../lib/pendingImport.js'
import { detectLocale } from '../composables/useI18n.js'
import { withTimeout } from '../lib/withTimeout.js'
const route = useRoute()
const router = useRouter()
const { getSession } = useAuth()
const { insertWhisky, loadWhiskies } = useWhiskies()
const { toast } = useToast()
const { t } = useI18n()

const typeBadgeStyle = TYPE_BADGE_STYLE
const whisky  = ref(null)
const loading = ref(true)
const loadError = ref(false)
const importing = ref(false)
const alreadyHave = ref(false)
const guestSaved = ref(false)

useNoindex()

const details = computed(() => [
  { label: t.value.shareDetailLabels.distillery, val: whisky.value?.distillery },
  { label: t.value.shareDetailLabels.origin,     val: whisky.value?.origin },
  { label: t.value.shareDetailLabels.style,      val: t.value.types[whisky.value?.type] },
  { label: t.value.shareDetailLabels.age,        val: whisky.value?.age },
  { label: t.value.shareDetailLabels.price,      val: whisky.value?.price },
  { label: t.value.shareDetailLabels.date,       val: whisky.value?.date },
  { label: t.value.shareDetailLabels.nose,       val: whisky.value?.nose },
  { label: t.value.shareDetailLabels.palate,     val: whisky.value?.palate },
].filter(d => d.val))

onMounted(async () => {
  detectLocale()   // first-time visitors arrive here, not on the landing page
  // The public share must not wait on auth/session restore: start the RPC
  // right away and let session/collection loads settle in parallel.
  load()
  try {
    const session = await getSession()
    if (session) loadWhiskies().then(checkDuplicate).catch(() => {})
  } catch (e) {
    console.error('ShareView session restore failed:', e)
  }
})

function rememberShare() {
  const stored = setPendingImport('share', route.params.id)
  if (stored === false) toast('⚠ ' + t.value.guestSaveFailed)
}

async function load() {
  loading.value = true
  loadError.value = false
  try {
    // SECURITY DEFINER RPC: returns one share by id (owner ids stripped).
    // The timeout turns a hung request into the retryable error state.
    const { data, error } = await withTimeout(sb.rpc('get_shared_whisky', { p_share_id: String(route.params.id) }), 15000)
    if (error) throw error
    whisky.value = sanitizePhoto(data ?? null)
    if (whisky.value) guestSaved.value = guestHas(whisky.value.name, whisky.value.distillery || '')
    checkDuplicate()
  } catch (e) {
    console.error('ShareView load failed:', e)
    if (!whisky.value) loadError.value = true
  } finally {
    loading.value = false
  }
}

function checkDuplicate() {
  if (!whisky.value) return
  const name = (whisky.value.name || '').toLowerCase().trim()
  const dist = (whisky.value.distillery || '').toLowerCase().trim()
  alreadyHave.value = whiskies.value.some(w =>
    w.list !== 'trash' &&
    (w.name || '').toLowerCase().trim() === name &&
    (w.distillery || '').toLowerCase().trim() === dist
  )
}

function guestSaveDram() {
  if (!whisky.value || guestSaved.value) return
  const stored = guestAdd(pickImportFields(whisky.value))
  if (stored === false) { toast('⚠ ' + t.value.guestSaveFailed); return }
  guestSaved.value = true
  track('guest_saved', { via: 'dram' })
  toast(t.value.guestSaved)
}

async function doImport() {
  if (!currentUser.value || alreadyHave.value) return
  importing.value = true
  const fields = pickImportFields(whisky.value)
  try {
    await insertWhisky({ id: Date.now(), ...fields, list: 'wishlist' })
    track('share_imported', { via: 'dram' })
    // Best-effort: the database ignores accounts older than a week.
    Promise.resolve(sb.rpc?.('record_referral', { p_share_id: String(route.params.id) })).catch(() => {})
    toast(t.value.addedToWishlist(whisky.value.name))
    router.push({ path: '/app', query: { list: 'wishlist' } })
  } catch (e) {
    console.error('ShareView import failed:', e)
    if (e?.code === 'already-exists') {
      alreadyHave.value = true
      toast(e?.message || t.value.alreadyInCollection)
    } else {
      toast(t.value.importFailed)
    }
  } finally {
    importing.value = false
  }
}
</script>

<style scoped>
.share-brand-link { color: inherit; text-decoration: none; white-space: nowrap; }
.share-brand-link span { color: var(--amber-light); }
.share-brand-cta {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0 14px;
  border-radius: 8px;
  background: var(--amber);
  color: var(--on-amber);
  font-size: 0.82rem;
  font-weight: 600;
  letter-spacing: 0;
  text-decoration: none;
  white-space: nowrap;
}
.share-brand-cta:hover { background: var(--amber-light); }
@media (max-width: 380px) {
  .share-brand-cta { font-size: 0.75rem; padding: 0 10px; }
}
.share-brand-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 24px;
  border-bottom: 0.5px solid var(--border);
  font-size: 1rem;
  font-weight: 600;
  letter-spacing: -0.025em;
  color: var(--text-primary);
  margin-bottom: 0;
}
.share-brand-bar span { color: var(--amber-light); }

.share-container {
  width: min(900px, 92%);
  max-width: 900px;
  margin: 40px auto;
  border: 0.5px solid var(--border);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: var(--shadow-card);
  background: var(--bg-modal);
}
.share-title-bar {
  padding: 20px 24px 16px;
  border-bottom: 0.5px solid var(--border);
}
.share-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.cm-badge {
  font-size:0.75rem;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  padding: 2px 8px;
  border-radius: 20px;
}
.share-distillery {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--text-secondary);
}
.share-whisky-name {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.03em;
  color: var(--text-primary);
  margin-bottom: 6px;
}
.share-three-col {
  display: grid;
  grid-template-columns: 160px 1fr 1fr;
  gap: 0;
  align-items: start;
}
.share-col-photo {
  padding: 20px 12px;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  border-right: 0.5px solid var(--border);
}
.share-photo-wrap {
  background: var(--bg-input);
  border-radius: 10px;
  border: 0.5px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  width: 100%;
  aspect-ratio: 2/3;
}
.share-photo {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.share-col-details {
  padding: 20px 16px 20px 20px;
  border-right: 0.5px solid var(--border);
}
.share-col-flavour {
  padding: 20px 20px 20px 16px;
}
.share-actions {
  padding: 16px 20px;
  border-top: 0.5px solid var(--border);
  display: flex;
  gap: 8px;
}

@media (max-width: 900px) {
  .share-three-col {
    grid-template-columns: 1fr 1fr;
  }
  .share-col-photo {
    grid-row: span 1;
  }
  .share-col-flavour {
    grid-column: 1 / -1;
    border-top: 0.5px solid var(--border);
    padding: 16px 20px;
  }
}
@media (max-width: 700px) {
  .share-container {
    width: 100%;
    margin: 0;
    border-radius: 0;
    border-left: none;
    border-right: none;
    border-top: none;
  }
  .share-three-col {
    grid-template-columns: 1fr;
  }
  .share-col-photo {
    border-right: none;
    border-bottom: 0.5px solid var(--border);
    padding: 16px;
  }
  .share-photo-wrap {
    aspect-ratio: unset;
    height: 200px;
  }
  .share-col-details {
    border-right: none;
    border-bottom: 0.5px solid var(--border);
    padding: 16px;
  }
  .share-col-flavour { padding: 16px; }
  .share-title-bar { padding: 16px; }
}

.share-rating { display: inline-flex; gap: 2px; margin-left: 4px; }
.share-star-on  { color: var(--amber-light); fill: var(--amber-light); }
.share-star-off { color: var(--border-hi); }

.share-back-link {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.8rem;
  padding: 10px;
  min-height: 40px;
  display: inline-flex;
  align-items: center;
  color: var(--amber-light);
  margin-top: 0.5rem;
}
</style>