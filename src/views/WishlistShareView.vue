<template>
  <div v-if="loading" class="share-error" role="status">
    <div class="share-loading-brand">The <span>Dram</span> Journal</div>
    <div class="share-error-icon"><SparklesIcon :size="36" /></div>
    <div class="share-error-txt">{{ t.loading }}</div>
  </div>

  <main v-else-if="loadError || !items.length" class="share-error">
    <div class="share-error-icon"><SparklesIcon :size="36" /></div>
    <div class="share-error-txt">{{ loadError ? t.shareLoadFailed : t.wishlistNotFound }}</div>
    <button v-if="loadError" class="btn-retry" @click="load">{{ t.tryAgain }}</button>
    <RouterLink to="/" class="share-back-link">{{ t.backToJournal }}</RouterLink>
  </main>

  <main v-else>
    <div class="share-hero">
      <RouterLink :to="currentUser ? '/app' : '/'" class="share-brand" style="display:block;text-decoration:none;">The <span>Dram</span> Journal</RouterLink>
      <div class="share-whisky-name" style="font-size:1.6rem;"><SparklesIcon :size="18" style="display:inline;vertical-align:middle;margin-right:6px;" />{{ t.wishlist }}</div>
      <div class="share-meta" style="margin-top:0.5rem;">
        <span style="font-family:'JetBrains Mono',monospace;font-size:0.75rem;color:var(--peat-light);letter-spacing:0.1em;text-transform:uppercase;">
          {{ items.length }} {{ items.length === 1 ? t.bottle : t.bottles }}
          · {{ t.shared }} {{ sharedDate }}
        </span>
      </div>
    </div>

    <div class="wl-wrap">
      <div class="wl-grid">
        <div v-for="item in items" :key="item.id" class="wl-card">
          <img v-if="item.photo_url" class="wl-photo" :src="item.photo_url" :alt="item.name" loading="lazy" decoding="async">
          <div class="wl-body">
            <span class="wcard-type" :class="`type-${item.type}`">{{ t.types[item.type] }}</span>
            <div class="wl-distillery">{{ item.distillery || '—' }}</div>
            <div class="wl-name">{{ item.name }}</div>
            <div v-if="item.age" class="wl-age">{{ item.age }}</div>
            <div v-if="item.notes" class="wl-notes">{{ item.notes }}</div>
          </div>
          <div v-if="!currentUser" class="wl-card-action">
            <button class="wcard-btn" :disabled="guestSavedIds.has(item.id)" @click="guestSaveOne(item)">
              {{ guestSavedIds.has(item.id) ? t.guestSaved : t.addToMyWishlistOne }}
            </button>
          </div>
          <div v-if="currentUser" class="wl-card-action">
            <button
              class="wcard-btn"
              :disabled="importedIds.has(item.id) || importingId === item.id"
              :aria-busy="importingId === item.id"
              @click="doImportOne(item)"
            >
              {{ importedIds.has(item.id) ? t.added : (importingId === item.id ? t.importing : t.addToMyWishlistOne) }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="currentUser" class="share-actions">
      <button class="btn-t btn-primary" :disabled="importing" @click="doImportAll">
        {{ importing ? t.importing : t.addAllTo(items.length) }}
      </button>
      <RouterLink to="/app" class="btn-t btn-outline" style="text-decoration:none;">{{ t.backToJournalBtn }}</RouterLink>
    </div>

    <div v-else class="share-join">
      <div class="share-join-title">{{ t.shareJoinTitle }}</div>
      <p class="share-join-text">{{ t.wishlistJoinText }}</p>
      <div class="share-join-actions">
        <RouterLink :to="{ path: '/app', query: { auth: 'register' } }" class="share-join-primary" @click="rememberShare">{{ t.shareJoinCta }}</RouterLink>
        <button type="button" class="share-join-secondary" :disabled="guestSavedAll" @click="guestSaveAll">{{ guestSavedAll ? t.guestSaved : t.addAllTo(items.length) }}</button>
        <RouterLink :to="{ path: '/app', query: { auth: 'login' } }" class="share-join-secondary" @click="rememberShare">{{ t.signInToImport }}</RouterLink>
      </div>
      <div class="share-join-note">{{ t.shareJoinNote }}</div>
    </div>

  </main>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Sparkles as SparklesIcon } from 'lucide-vue-next'
import { sb } from '../lib/supabase.js'
import { currentUser, useAuth } from '../composables/useAuth.js'
import { useWhiskies } from '../composables/useWhiskies.js'
import { useToast } from '../composables/useToast.js'
import { useI18n } from '../composables/useI18n.js'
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

const items = ref([])
const loading = ref(true)
const loadError = ref(false)
const importing = ref(false)
const importingId = ref(null)
const importedIds = ref(new Set())
const guestSavedIds = ref(new Set())
const guestSavedAll = ref(false)
const sharedAt = ref(null)

useNoindex()

const sharedDate = computed(() => {
  if (!sharedAt.value) return ''
  return new Date(sharedAt.value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
})

onMounted(async () => {
  detectLocale()
  // Don't make the public wishlist wait on auth/session restore.
  load()
  try {
    const session = await getSession()
    // insertWhisky's duplicate guard compares against the loaded collection.
    if (session) loadWhiskies().catch(() => {})
  } catch (e) {
    console.error('WishlistShareView session restore failed:', e)
  }
})

function rememberShare() {
  const stored = setPendingImport('wishlist', route.params.id)
  if (stored === false) toast('⚠ ' + t.value.guestSaveFailed)
}

async function load() {
  loading.value = true
  loadError.value = false
  try {
    const { data, error } = await withTimeout(sb.rpc('get_shared_wishlist', { p_share_id: String(route.params.id) }), 15000)
    if (error) throw error
    if (!data) { items.value = []; return }
    items.value = Array.isArray(data.items) ? data.items.map(i => sanitizePhoto(i)) : []
    sharedAt.value = data.shared_at ?? null
    // Reflect bottles this device already saved as a guest.
    const saved = new Set(items.value.filter(i => guestHas(i.name, i.distillery)).map(i => i.id))
    if (saved.size) guestSavedIds.value = saved
    if (items.value.length && saved.size === items.value.length) guestSavedAll.value = true
  } catch (e) {
    console.error('WishlistShareView load failed:', e)
    loadError.value = true
  } finally {
    loading.value = false
  }
}

function guestSaveOne(item) {
  if (guestSavedIds.value.has(item.id)) return
  const stored = guestAdd(pickImportFields(item))
  if (stored === false) { toast('⚠ ' + t.value.guestSaveFailed); return }
  guestSavedIds.value = new Set([...guestSavedIds.value, item.id])
  if (items.value.every(i => guestSavedIds.value.has(i.id))) guestSavedAll.value = true
  track('guest_saved', { via: 'wishlist_item' })
  toast(t.value.guestSaved)
}
function guestSaveAll() {
  if (guestSavedAll.value) return
  let failed = false
  for (const item of items.value) {
    if (guestSavedIds.value.has(item.id)) continue
    const stored = guestAdd(pickImportFields(item))
    if (stored === false) { failed = true; break }
    guestSavedIds.value = new Set([...guestSavedIds.value, item.id])
  }
  if (failed) { toast('⚠ ' + t.value.guestSaveFailed); return }
  guestSavedAll.value = true
  track('guest_saved', { via: 'wishlist_all', count: items.value.length })
  toast(t.value.guestSaved)
}

async function doImportOne(item) {
  // Single and bulk imports share the same lock so they cannot race each other.
  if (!currentUser.value || importedIds.value.has(item.id) || importingId.value || importing.value) return
  importingId.value = item.id
  const fields = pickImportFields(item)
  try {
    await insertWhisky({ id: Date.now(), ...fields, list: 'wishlist' })
    track('share_imported', { via: 'wishlist_item' })
    importedIds.value = new Set([...importedIds.value, item.id])
    toast(t.value.addedToWishlist(item.name))
  } catch (e) {
    console.error('WishlistShareView import item failed:', e)
    if (e?.code === 'already-exists') {
      importedIds.value = new Set([...importedIds.value, item.id])
      toast(e?.message || t.value.alreadyInCollection)
    } else {
      toast(t.value.importFailed)
    }
  } finally {
    importingId.value = null
  }
}

async function doImportAll() {
  if (!currentUser.value || importing.value || importingId.value) return
  importing.value = true
  let added = 0
  let failed = 0
  const candidates = items.value.filter(i => !importedIds.value.has(i.id))
  for (const item of candidates) {
    const fields = pickImportFields(item)
    try {
      await insertWhisky({ id: Date.now() + added + failed, ...fields, list: 'wishlist' })
      importedIds.value = new Set([...importedIds.value, item.id])
      added++
    } catch (e) {
      if (e?.code === 'already-exists') {
        importedIds.value = new Set([...importedIds.value, item.id])
      } else {
        console.error('WishlistShareView bulk import item failed:', e)
        failed++
      }
    }
  }
  importing.value = false
  if (failed > 0) {
    toast(t.value.addedXofY(added, candidates.length))
  } else {
    toast(t.value.addedAllToWishlist(added))
    router.push({ path: '/app', query: { list: 'wishlist' } })
  }
}
</script>

<style scoped>
.wl-wrap { padding: 1.5rem 2.5rem; }
@media (max-width: 700px) {
  .wl-wrap { padding: 1rem 1.2rem; }
}
.wl-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 12px;
}
.wl-card {
  background: var(--bg-card);
  border: 0.5px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.wl-photo {
  width: 100%;
  height: 140px;
  object-fit: cover;
  display: block;
  border-bottom: 0.5px solid var(--border);
}
.wl-body {
  padding: 0.9rem 1rem;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  flex: 1;
}
.wl-distillery {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin-top: 4px;
}
.wl-name {
  font-family: 'Inter', sans-serif; font-weight: 600; letter-spacing: -0.01em;
  font-size: 1rem;
  font-weight: 400;
  line-height: 1.25;
  color: var(--cream);
}
.wl-age {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
}
.wl-notes {
  font-family: 'Inter', sans-serif;
  font-size: 0.75rem;
  color: var(--peat-light);
  font-style: italic;
  line-height: 1.5;
  margin-top: 4px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.wl-card-action {
  padding: 0 1rem 0.8rem;
}
.wl-card-action .wcard-btn {
  width: 100%;
  padding: 6px 0;
}
.wcard-btn:disabled {
  border-color: var(--success);
  color: var(--success-soft);
  cursor: default;
  opacity: 0.8;
}

.share-back-link {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  min-height: 40px;
  display: inline-flex;
  align-items: center;
  padding: 0 8px;
  color: var(--amber-light);
  margin-top: 0.5rem;
}

@media (max-width: 680px) {
  .wl-grid { grid-template-columns: 1fr; }
}
</style>
