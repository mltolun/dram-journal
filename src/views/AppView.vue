<template>
  <!-- Auth screen -->
  <!-- Session still being read from storage: don't flash the sign-in form at signed-in users -->
  <div v-if="!currentUser && !sessionChecked" class="auth-screen" role="status">
    <span class="sr-only">{{ t.loading }}</span>
  </div>
  <div v-else-if="!currentUser" class="auth-screen">
    <AuthBox :initial-tab="route.query.auth === 'register' ? 'register' : 'login'" />
  </div>

  <!-- Main app: sidebar + content -->
  <div v-else class="app-layout">

    <!-- Fixed left sidebar (becomes bottom nav on mobile) -->
    <AppSidebar :active-list="activeList" @set-list="setActiveList" />

    <!-- Main scrollable column -->
    <div class="main-content">
      <div class="sticky-top">
        <AppHeader />

        <AppToolbar
          :selected-count="selected.length"
          :compare-open="compareOpen"
          :active-list="activeList"
          :on-clear-selected="clearSelected"
          :filters-open="filtersOpen"
          :filter-count="activeFilterCount"
          @compare="toggleCompare"
          @filter="filtersOpen = !filtersOpen"
          @add="openAddModal"
          @scan="scanOpen = true"
        />
      </div>

      <!-- Cascading filter bar (journal only) -->
      <div v-if="activeList === 'journal' && filtersOpen" class="filter-bar" role="group" :aria-label="t.filters">
        <select v-model="filterCountry" class="filter-select" :aria-label="t.country">
          <option value="">{{ t.allCountries }}</option>
          <option v-for="c in availableCountries" :key="c" :value="c">{{ c }}</option>
        </select>
        <select v-model="filterRegion" class="filter-select" :aria-label="t.region">
          <option value="">{{ t.allRegions }}</option>
          <option v-for="r in availableRegions" :key="r" :value="r">{{ r }}</option>
        </select>
        <select v-model="filterDistillery" class="filter-select" :aria-label="t.distillery">
          <option value="">{{ t.allDistilleries }}</option>
          <option v-for="d in availableDistilleries" :key="d" :value="d">{{ d }}</option>
        </select>
        <select v-model="filterAge" class="filter-select" :aria-label="t.ageMaturation">
          <option value="">{{ t.allAges }}</option>
          <option v-for="a in availableAges" :key="a" :value="a">{{ a === 'NAS' ? 'NAS' : a + ' yo' }}</option>
        </select>
        <div class="filter-sort-group">
          <select v-model="sortBy" class="filter-select" :aria-label="t.sortBy">
            <option value="date">{{ t.sortDate }}</option>
            <option value="rating">{{ t.sortRating }}</option>
            <option value="name">{{ t.sortName }}</option>
          </select>
          <button class="btn-sort-dir" @click="sortDir = sortDir === 'desc' ? 'asc' : 'desc'" :title="sortDir === 'desc' ? t.sortDescHint : t.sortAscHint" :aria-label="sortDir === 'desc' ? t.sortDescHint : t.sortAscHint">
            <ArrowDownIcon v-if="sortDir === 'desc'" :size="13" aria-hidden="true" />
            <ArrowUpIcon v-else :size="13" aria-hidden="true" />
          </button>
        </div>
        <button v-if="activeFilterCount > 0" class="btn-clear-filters" @click="clearFilters">{{ t.clearFilters }}</button>
      </div>

      <!-- Grid area -->
      <div class="grid-area">

        <!-- ── View-toggle row (journal only) ── -->
        <div v-if="activeList === 'journal'" class="view-toggle-row">
          <button
            class="view-toggle-btn"
            :class="{ active: viewMode === 'gallery' }"
            @click="viewMode = 'gallery'"
            :aria-pressed="viewMode === 'gallery'"
            :aria-label="t.galleryView"
          ><LayoutGridIcon :size="13" aria-hidden="true" /> {{ t.galleryView }}</button>
          <button
            class="view-toggle-btn"
            :class="{ active: viewMode === 'list' }"
            @click="viewMode = 'list'"
            :aria-pressed="viewMode === 'list'"
            :aria-label="t.listView"
          ><ListIcon :size="13" aria-hidden="true" /> {{ t.listView }}</button>
          <button
            class="view-toggle-btn"
            :class="{ active: viewMode === 'timeline' }"
            @click="viewMode = 'timeline'"
            :aria-pressed="viewMode === 'timeline'"
            :aria-label="t.timeline"
          ><CalendarIcon :size="13" aria-hidden="true" /> {{ t.timeline }}</button>
        </div>

        <!-- ── Streak + next badge (phones; desktop shows these in the sidebar) ── -->
        <ProgressStrip v-if="activeList === 'journal'" />

        <!-- ── Wishlist: two-column layout ── -->
        <div v-if="activeList === 'wishlist'" class="wishlist-layout">
          <div class="wishlist-col">
            <div class="wishlist-head">
              <div class="wishlist-section-lbl"><SparklesIcon :size="12" style="display:inline;vertical-align:middle;margin-right:5px;" />{{ t.wishlist }}</div>
              <button v-if="wishlist.length > 0" type="button" class="btn-share-wishlist" @click="wishlistShareOpen = true">
                <Share2Icon :size="14" aria-hidden="true" /> {{ t.shareWishlist }}
              </button>
            </div>
            <div class="whisky-grid wishlist-grid">
              <div class="error-grid" v-if="loadError" role="alert">
                <div class="error-text">{{ t.loadFailed }}</div>
                <button class="btn-retry" @click="reload">{{ t.tryAgain }}</button>
              </div>
              <div class="empty-grid empty-start" v-else-if="activeItems.length === 0 && syncStatus !== 'loading'">
                <div class="empty-start-icon"><SparklesIcon :size="30" aria-hidden="true" /></div>
                <template v-if="searchQuery.trim()">
                  <div class="empty-start-text">{{ t.noSearchMatches }}</div>
                </template>
                <template v-else>
                  <div class="empty-start-title">{{ t.emptyWishlistTitle }}</div>
                  <div class="empty-start-text">{{ t.emptyWishlistText }}</div>
                  <div class="empty-start-actions">
                    <button type="button" class="empty-start-btn empty-start-btn--primary" @click="openAddModal">
                      <SearchIcon :size="16" aria-hidden="true" /> {{ t.emptySearchCta }}
                    </button>
                  </div>
                </template>
              </div>
              <div class="empty-grid" v-else-if="activeItems.length === 0" role="status">
                <div class="empty-text">{{ t.loading }}</div>
              </div>
              <WhiskyCard
                v-for="w in activeItems"
                :key="w.id"
                :whisky="w"
                :selected="false"
                :select-color="null"
                @view="openViewModal"
                @delete="doDelete(w)"
                @share="openShareModal(w)"
                @move="doMoveToJournal(w)"
                @dram="openLogModal(w)"
              />
            </div>
          </div>
          <div class="recs-col">
            <RecommendationsPanel />
          </div>
        </div>

        <!-- ── Journal grid ── -->
        <div
          v-if="activeList === 'journal' && viewMode !== 'timeline'"
          class="whisky-grid"
          :class="{ 'list-view': viewMode === 'list' }"
        >
          <template v-if="loadError">
            <div class="error-grid" role="alert">
              <div class="error-text">{{ t.loadFailed }}</div>
              <button class="btn-retry" @click="reload">{{ t.tryAgain }}</button>
            </div>
          </template>
          <template v-else-if="activeItems.length === 0 && syncStatus !== 'loading'">
            <div class="empty-grid empty-start">
              <div class="empty-start-icon"><GlassWaterIcon :size="30" aria-hidden="true" /></div>
              <template v-if="journal.length > 0">
                <div class="empty-start-text">{{ t.noSearchMatches }}</div>
                <button v-if="activeFilterCount > 0 || searchQuery" type="button" class="btn-retry" @click="clearFilters(); searchQuery = ''">{{ t.clearFilters }}</button>
              </template>
              <template v-else>
                <div class="empty-start-title">{{ t.emptyJournalTitle }}</div>
                <div class="empty-start-text">{{ t.emptyJournalText }}</div>
                <div class="empty-start-actions">
                  <button type="button" class="empty-start-btn empty-start-btn--primary" @click="openAddModal">
                    <SearchIcon :size="16" aria-hidden="true" /> {{ t.emptySearchCta }}
                  </button>
                  <button type="button" class="empty-start-btn" @click="scanOpen = true">
                    <CameraIcon :size="16" aria-hidden="true" /> {{ t.emptyScanCta }}
                  </button>
                </div>
              </template>
            </div>
          </template>
          <template v-else-if="activeItems.length === 0">
            <div class="empty-grid" role="status">
              <div class="empty-text">{{ t.loading }}</div>
            </div>
          </template>
          <WhiskyCard
            v-for="w in activeItems"
            :key="w.id"
            :whisky="w"
            :selected="selected.includes(w.id)"
            :select-color="selected.includes(w.id) ? COLOR_HEX[selected.indexOf(w.id)] : null"
            :compact="viewMode === 'list'"
            @view="openViewModal"
            @toggle="toggleSelect(w.id)"
            @delete="doDelete(w)"
            @share="openShareModal(w)"
            @dram="openLogModal(w)"
          />
        </div>

        <!-- ── Timeline (journal sub-view) ── -->
        <TimelinePanel v-if="activeList === 'journal' && viewMode === 'timeline'" :entries="timelineEntries" @open-entry="openTimelineEntry" />

        <!-- ── Community Feed ── -->
        <FeedPanel v-if="activeList === 'feed'" />

        <!-- ── Trash (journal tab) ── -->
        <template v-if="activeList === 'journal' && trash.length > 0">
          <div class="trash-divider">
            <span><Trash2Icon :size="12" /> {{ t.trashSection }} · {{ t.trashAutoFlush }}</span>
          </div>
          <div class="whisky-grid trash-grid" :class="{ 'list-view': viewMode === 'list' }">
            <WhiskyCard
              v-for="w in trash"
              :key="w.id"
              :whisky="w"
              :selected="false"
              :select-color="null"
              :compact="viewMode === 'list'"
              @restore="doRestore(w)"
              @delete="doHardDelete(w)"
            />
          </div>
        </template>

      </div><!-- /grid-area -->
    </div><!-- /main-content -->

    <!-- ── Floating Action Button ── -->
    <div v-if="showFab" class="fab-wrap" ref="fabWrap">
      <button
        class="fab"
        @click.stop="fabOpen = !fabOpen"
        :aria-label="t.logNewDram"
        :aria-expanded="fabOpen"
      >
        <PlusIcon :size="22" aria-hidden="true" />
      </button>
      <transition name="fab-menu">
        <div v-if="fabOpen" class="fab-menu" role="menu">
          <button class="fab-menu-item" @click.stop="chooseFab('add')" role="menuitem">
            <SearchIcon :size="14" aria-hidden="true" />
            <span class="fab-menu-label">{{ t.searchCatalogue }}</span>
          </button>
          <button class="fab-menu-item" @click.stop="chooseFab('scan')" role="menuitem">
            <CameraIcon :size="14" aria-hidden="true" />
            <span class="fab-menu-label">{{ t.scanBottle }}</span>
          </button>
        </div>
      </transition>
    </div>

    <!-- ── Panels ── -->
    <ComparePanel
      v-if="compareOpen && selected.length > 0"
      :whiskies="selectedWhiskies"
      @close="compareOpen = false"
    />

    <WhiskyModal
      v-if="modalOpen"
      :key="editingWhisky?.id"
      :editing="editingWhisky"
      :prefill="scanPrefill"
      :list="activeList"
      :view-mode="isViewMode"
      :quick-log="quickLogMode"
      @saved="onSaved"
      @share="openShareModal"
      @log-existing="onLogExisting"
      @close="modalOpen = false; scanPrefill = null; quickLogMode = false"
    />

    <ShareModal
      v-if="shareModalWhisky"
      :whisky="shareModalWhisky"
      :initial-tab="shareModalInitialTab"
      @close="shareModalWhisky = null"
    />

    <PostSaveSharePrompt
      v-if="sharePromptWhisky"
      :whisky="sharePromptWhisky"
      @share="launchShareFromPrompt"
      @close="sharePromptWhisky = null"
    />

    <ScanModal
      v-if="scanOpen"
      :list="activeList"
      @saved="onScanSaved"
      @close="scanOpen = false"
    />

    <WishlistShareModal
      v-if="wishlistShareOpen"
      :items="wishlist"
      @close="wishlistShareOpen = false"
    />

    <EmailPrefsPanel v-if="emailPrefsOpen" @close="emailPrefsOpen = false" />

  </div>
</template>

<script setup>
import { storage } from '../lib/storage.js'
import { ref, computed, watch, onMounted, onBeforeUnmount, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth, currentUser } from '../composables/useAuth.js'
import { useWhiskies, journal, wishlist, trash, dramLogs } from '../composables/useWhiskies.js'
import { myFollowers } from '../composables/useSubscriptions.js'
import { loadEarnedBadges, checkBadges } from '../composables/useBadges.js'
import { usePhoto } from '../composables/usePhoto.js'
import { useToast } from '../composables/useToast.js'
import { useI18n, detectLocale } from '../composables/useI18n.js'
import { searchQuery } from '../composables/useSearch.js'
import { COLOR_HEX } from '../lib/constants.js'
import { statsOpen, subsOpen, featureOpen, inboxOpen, emailPrefsOpen } from '../composables/usePanels.js'
import { takePendingImport } from '../lib/pendingImport.js'
import {
  Plus as PlusIcon,
  Search as SearchIcon,
  Camera as CameraIcon,
  ArrowDown as ArrowDownIcon,
  ArrowUp as ArrowUpIcon,
  LayoutGrid as LayoutGridIcon,
  List as ListIcon,
  Calendar as CalendarIcon,
  GlassWater as GlassWaterIcon,
  Sparkles as SparklesIcon,
  Trash2 as Trash2Icon,
  Share2 as Share2Icon,
} from 'lucide-vue-next'

import AuthBox             from '../components/AuthBox.vue'
import AppHeader           from '../components/AppHeader.vue'
import AppToolbar          from '../components/AppToolbar.vue'
import AppSidebar          from '../components/AppSidebar.vue'
import WhiskyCard          from '../components/WhiskyCard.vue'
import WhiskyModal         from '../components/WhiskyModal.vue'
import PostSaveSharePrompt from '../components/PostSaveSharePrompt.vue'
import ProgressStrip       from '../components/ProgressStrip.vue'

// Opened on demand — kept out of the initial /app download.
const ComparePanel         = defineAsyncComponent(() => import('../components/ComparePanel.vue'))
const ShareModal           = defineAsyncComponent(() => import('../components/ShareModal.vue'))
const ScanModal            = defineAsyncComponent(() => import('../components/ScanModal.vue'))
const RecommendationsPanel = defineAsyncComponent(() => import('../components/RecommendationsPanel.vue'))
const TimelinePanel        = defineAsyncComponent(() => import('../components/TimelinePanel.vue'))
const FeedPanel            = defineAsyncComponent(() => import('../components/FeedPanel.vue'))
const WishlistShareModal   = defineAsyncComponent(() => import('../components/WishlistShareModal.vue'))
const EmailPrefsPanel      = defineAsyncComponent(() => import('../components/EmailPrefsPanel.vue'))

const { getSession } = useAuth()
const { loadWhiskies, whiskies, syncStatus, loadError, deleteWhisky, moveToJournal, moveToTrash, restoreFromTrash } = useWhiskies()
const { deletePhoto } = usePhoto()
const { toast } = useToast()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const activeList    = ref('journal')
const selected      = ref([])
const compareOpen   = ref(false)
const modalOpen     = ref(false)
const editingWhisky = ref(null)
const isViewMode    = ref(false)
const shareModalWhisky = ref(null)
const shareModalInitialTab = ref('send')
const sharePromptWhisky = ref(null)
const scanOpen      = ref(false)
const scanPrefill   = ref(null)
const viewMode      = ref('gallery') // 'gallery' | 'list'
const quickLogMode   = ref(false)
const wishlistShareOpen = ref(false)
const sessionChecked = ref(false)

// FAB
const fabOpen = ref(false)
const fabWrap = ref(null)
const showFab = computed(() => activeList.value !== 'feed')

function chooseFab(action) {
  fabOpen.value = false
  if (action === 'add') openAddModal()
  else scanOpen.value = true
}

function onFabClickOutside(e) {
  if (fabWrap.value && !fabWrap.value.contains(e.target)) fabOpen.value = false
}

onMounted(() => document.addEventListener('click', onFabClickOutside))
onBeforeUnmount(() => document.removeEventListener('click', onFabClickOutside))

watch(activeList, () => {
  fabOpen.value = false
})

// ── Filters ──────────────────────────────────────────────────────────────────
const filtersOpen      = ref(false)
const filterCountry    = ref('')
const filterRegion     = ref('')
const filterDistillery = ref('')
const filterAge        = ref('')
const sortBy           = ref('date')   // 'date' | 'rating' | 'name'
const sortDir          = ref('desc')   // 'desc' | 'asc'

function parseAge(v) {
  const m = String(v || '').match(/\d+/)
  return m ? parseInt(m[0]) : null
}

const availableCountries = computed(() =>
  [...new Set(journal.value.map(w => w.origin).filter(Boolean))].sort()
)
const afterCountry = computed(() => {
  if (!filterCountry.value) return journal.value
  return journal.value.filter(w => w.origin === filterCountry.value)
})
const availableRegions = computed(() =>
  [...new Set(afterCountry.value.map(w => w.region).filter(Boolean))].sort()
)
const afterCountryAndRegion = computed(() => {
  if (!filterRegion.value) return afterCountry.value
  return afterCountry.value.filter(w => w.region === filterRegion.value)
})
const availableDistilleries = computed(() =>
  [...new Set(afterCountryAndRegion.value.map(w => w.distillery).filter(Boolean))].sort()
)
const availableAges = computed(() => {
  const ages = new Set()
  journal.value.forEach(w => {
    const a = parseAge(w.age)
    ages.add(a !== null ? String(a) : 'NAS')
  })
  return [...ages].sort((a, b) => {
    if (a === 'NAS') return 1
    if (b === 'NAS') return -1
    return parseInt(a) - parseInt(b)
  })
})

watch(filterCountry, () => {
  if (filterRegion.value && !availableRegions.value.includes(filterRegion.value)) filterRegion.value = ''
  if (filterDistillery.value && !availableDistilleries.value.includes(filterDistillery.value)) filterDistillery.value = ''
})
watch(filterRegion, () => {
  if (filterDistillery.value && !availableDistilleries.value.includes(filterDistillery.value)) filterDistillery.value = ''
})

const filteredJournal = computed(() => {
  let items = afterCountryAndRegion.value
  if (filterDistillery.value) items = items.filter(w => w.distillery === filterDistillery.value)
  if (filterAge.value === 'NAS') {
    items = items.filter(w => parseAge(w.age) === null)
  } else if (filterAge.value) {
    const age = parseInt(filterAge.value)
    items = items.filter(w => parseAge(w.age) === age)
  }
  // Search query filter (name, distillery, origin/region)
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    items = items.filter(w =>
      w.name?.toLowerCase().includes(q) ||
      w.distillery?.toLowerCase().includes(q) ||
      w.origin?.toLowerCase().includes(q) ||
      w.region?.toLowerCase().includes(q)
    )
  }
  // Sort
  const dir = sortDir.value === 'asc' ? 1 : -1
  items = [...items].sort((a, b) => {
    if (sortBy.value === 'date') {
      const da = new Date(a.date || 0).getTime()
      const db = new Date(b.date || 0).getTime()
      return dir * (da - db)
    }
    if (sortBy.value === 'rating') {
      const ra = a.rating ?? -1
      const rb = b.rating ?? -1
      return dir * (ra - rb)
    }
    if (sortBy.value === 'name') {
      return dir * (a.name || '').localeCompare(b.name || '')
    }
    return 0
  })
    return items
  })

  const timelineEntries = computed(() => {
    if (!dramLogs.value || !whiskies.value) return []
    const filteredIds = new Set(filteredJournal.value.map(w => w.id))
    return dramLogs.value
      .filter(log => !log.whisky_id || filteredIds.has(log.whisky_id))
      .map(log => {
      const whisky = whiskies.value.find(w => w.id === log.whisky_id)
      return {
        id: log.whisky_id ? `${log.whisky_id}-${log.id}` : log.id,
        whisky_id: log.whisky_id,
        name: log.whisky_name || whisky?.name || 'Unknown',
        distillery: log.whisky_distillery || whisky?.distillery || '',
        photo_url: whisky?.photo_url || '',
        rating: log.rating ?? whisky?.rating ?? null,
        notes: log.notes ?? whisky?.notes ?? '',
        date: log.tasted_at,
        _whisky: whisky || (log.whisky_id ? { id: log.whisky_id, name: log.whisky_name } : null)
      }
    })
  })

  const activeFilterCount = computed(() =>
    [filterCountry, filterRegion, filterDistillery, filterAge]
      .filter(f => f.value !== '').length +
    (sortBy.value !== 'date' || sortDir.value !== 'desc' ? 1 : 0)
  )

function clearFilters() {
  filterCountry.value = filterRegion.value = filterDistillery.value = filterAge.value = ''
  sortBy.value = 'date'
  sortDir.value = 'desc'
}

const filteredWishlist = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return wishlist.value
  return wishlist.value.filter(w =>
    w.name?.toLowerCase().includes(q) ||
    w.distillery?.toLowerCase().includes(q) ||
    w.origin?.toLowerCase().includes(q) ||
    w.region?.toLowerCase().includes(q)
  )
})

const activeItems = computed(() => activeList.value === 'wishlist' ? filteredWishlist.value : filteredJournal.value)

const selectedWhiskies = computed(() =>
  selected.value.map(id => journal.value.find(w => w.id === id)).filter(Boolean)
)

let badgeWatcherActive = false
let initInFlight = null

// Mount and the auth watcher can both ask for this; they share one run.
function initUserData() {
  if (!initInFlight) initInFlight = doInitUserData().finally(() => { initInFlight = null })
  return initInFlight
}

async function doInitUserData() {
  await Promise.all([loadWhiskies(), loadEarnedBadges()])
  await checkBadges()

  if (!badgeWatcherActive) {
    badgeWatcherActive = true
    watch(
      () => {
        const j = journal.value
        const f = myFollowers.value
        return [
          j.length,
          j.filter(w => w.rating != null).length,
          j.filter(w => (w.ahumado ?? 0) >= 4).length,
          j.filter(w =>
            (w.dulzor ?? 0) > 0 && (w.ahumado ?? 0) > 0 && (w.cuerpo ?? 0) > 0 &&
            (w.frutado ?? 0) > 0 && (w.especiado ?? 0) > 0
          ).length,
          new Set(j.map(w => w.origin).filter(Boolean)).size,
          f.length,
        ].join(',')
      },
      checkBadges,
    )
  }
}

// ── Deep links ───────────────────────────────────────────────────────────────
// /app?open=inbox|stats|friends|add|scan|wishlist|feed|email-settings — used by
// e-mail buttons so each one lands on what it talks about. Applied once the
// user is signed in, then removed from the URL so a reload doesn't repeat it.
const DEEP_LINKS = {
  inbox:            () => { inboxOpen.value = true },
  stats:            () => { statsOpen.value = true },
  friends:          () => { subsOpen.value = true },
  feedback:         () => { featureOpen.value = true },
  'email-settings': () => { emailPrefsOpen.value = true },
  add:              () => { activeList.value = 'journal'; openAddModal() },
  scan:             () => { activeList.value = 'journal'; scanOpen.value = true },
  wishlist:         () => { activeList.value = 'wishlist' },
  feed:             () => { activeList.value = 'feed' },
}

function applyDeepLink() {
  // A share page the visitor wanted to import before signing up / in.
  const pending = takePendingImport()
  if (pending) { router.replace(pending); return }

  const open = route.query.open
  const action = typeof open === 'string' ? DEEP_LINKS[open] : null
  if (route.query.open !== undefined || route.query.auth !== undefined) {
    const { open: _open, auth: _auth, ...rest } = route.query
    router.replace({ path: route.path, query: rest })
  }
  if (action) action()
}

onMounted(async () => {
  // Detect locale from browser/IP for first-time visitors (no-op if already set)
  if (!storage.get('dj_locale')) detectLocale()

  if (route.query.list === 'wishlist') activeList.value = 'wishlist'
  let session = null
  try {
    session = await getSession()
  } finally {
    sessionChecked.value = true
  }
  if (session) {
    applyDeepLink()
    await initUserData()
  }
})

// Handle login that happens after the component is already mounted
// (onMounted ran while user was on the login screen, so getSession() returned null)
watch(currentUser, async (newUser, oldUser) => {
  if (newUser && !oldUser && sessionChecked.value) {
    applyDeepLink()
    await initUserData()
  }
})

function setActiveList(list) {
  activeList.value = list
  selected.value = []
  compareOpen.value = false
  filtersOpen.value = false
  clearFilters()
  searchQuery.value = ''
}

function toggleSelect(id) {
  const idx = selected.value.indexOf(id)
  if (idx >= 0) {
    selected.value.splice(idx, 1)
  } else {
    if (selected.value.length >= 3) { toast(t.value.maxWhiskies); return }
    selected.value.push(id)
  }
}

function toggleCompare() {
  if (selected.value.length < 2) { toast(t.value.selectFirst); return }
  compareOpen.value = !compareOpen.value
}

function clearSelected() {
  selected.value = []
  compareOpen.value = false
}

function openAddModal() {
  editingWhisky.value = null
  scanPrefill.value   = null
  isViewMode.value    = false
  quickLogMode.value  = false
  modalOpen.value = true
}

  function openViewModal(w) {
    editingWhisky.value = w ? { ...w } : null
    isViewMode.value    = true
    quickLogMode.value  = false
    modalOpen.value = true
  }

  function openTimelineEntry(entry) {
    openViewModal(entry._whisky || entry)
  }

function openLogModal(w) {
  editingWhisky.value = w
  isViewMode.value    = true
  quickLogMode.value  = true
  modalOpen.value = true
}

function openShareModal(w, initialTab = 'send') {
  shareModalWhisky.value = w
  shareModalInitialTab.value = initialTab
}

function launchShareFromPrompt() {
  if (!sharePromptWhisky.value) return
  shareModalWhisky.value = sharePromptWhisky.value
  // Nobody to send to yet? Go straight to the public link.
  shareModalInitialTab.value = myFollowers.value.length > 0 ? 'send' : 'link'
  sharePromptWhisky.value = null
}

async function reload() {
  try {
    await loadWhiskies()
  } catch (e) {
    console.error('reload failed:', e)
  }
}

async function doDelete(w) {
  if (w.list === 'wishlist') {
    if (!window.confirm(t.value.confirmDeleteWishlist(w.name))) return
    try {
      await deleteWhisky(w.id)
      if (w.photo_url) deletePhoto(w.id, null, w.photo_url)
      toast(t.value.deleted)
    } catch (err) {
      console.error('deleteWhisky failed:', err)
      toast('⚠ ' + t.value.actionFailed)
    }
    return
  }
  if (!window.confirm(t.value.confirmMoveToTrash(w.name))) return
  try {
    await moveToTrash(w.id)
    selected.value = selected.value.filter(id => id !== w.id)
    toast(t.value.trashMoved(w.name))
  } catch (err) {
    console.error('moveToTrash failed:', err)
    toast('⚠ ' + t.value.actionFailed)
  }
}

async function doRestore(w) {
  try {
    await restoreFromTrash(w.id)
    toast(t.value.trashRestored(w.name))
  } catch (err) {
    console.error('restoreFromTrash failed:', err)
    toast('⚠ ' + t.value.actionFailed)
  }
}

async function doHardDelete(w) {
  if (!window.confirm(t.value.confirmHardDelete(w.name))) return
  try {
    await deleteWhisky(w.id)
    if (w.photo_url) deletePhoto(w.id, null, w.photo_url)
    toast(t.value.deleted)
  } catch (err) {
    console.error('deleteWhisky failed:', err)
    toast('⚠ ' + t.value.actionFailed)
  }
}

async function doMoveToJournal(w) {
  try {
    await moveToJournal(w.id)
    toast(t.value.movedToJournal(w.name))
  } catch (err) {
    console.error('moveToJournal failed:', err)
    toast('⚠ ' + t.value.actionFailed)
  }
}

// A catalogue result the user already owns: journal → log another dram,
// wishlist → open the entry (from where it can be moved to the journal).
function onLogExisting(w) {
  if ((w.list || 'journal') === 'journal') openLogModal(w)
  else openViewModal(w)
}

function onScanSaved(w) {
  toast(t.value.whiskyAdded(w.name))
  if ((w.list || activeList.value) === 'journal' && storage.get('dj_no_share_prompt') !== '1') {
    sharePromptWhisky.value = w
  }
}

function onSaved(w) {
  modalOpen.value = false
  quickLogMode.value = false
  toast(editingWhisky.value ? t.value.whiskyUpdated(w.name) : t.value.whiskyAdded(w.name))
  if (!editingWhisky.value && (w.list || activeList.value) === 'journal' && storage.get('dj_no_share_prompt') !== '1') {
    sharePromptWhisky.value = w
  }
}
</script>

<style scoped>
/* ── Auth screen: scrolls when the keyboard leaves no room ── */
.auth-screen {
  position: fixed;
  inset: 0;
  z-index: 500;
  background: var(--peat);
  display: flex;
  overflow-y: auto;
  padding: 16px 0;
}
.auth-screen > :deep(.auth-box) { margin: auto; }

/* ── First-run / empty states ── */
.empty-start { padding: 3rem 1rem; gap: 0.6rem; }
.empty-start-icon { color: var(--amber); opacity: 0.7; }
.empty-start-title { font-size: 1.25rem; font-weight: 600; letter-spacing: -0.02em; color: var(--text-primary); text-align: center; }
.empty-start-text { font-size: 0.95rem; line-height: 1.5; color: var(--text-secondary); text-align: center; max-width: 26rem; }
.empty-start-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 0.8rem; width: 100%; max-width: 26rem; }
.empty-start-btn {
  flex: 1 1 180px;
  min-height: 48px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 18px;
  border-radius: 10px;
  border: 0.5px solid var(--border-hi);
  background: transparent;
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}
.empty-start-btn:hover { border-color: var(--amber); }
.empty-start-btn--primary { background: var(--amber); border-color: var(--amber); color: var(--on-amber); }
.empty-start-btn--primary:hover { background: var(--amber-light); }

/* ── Wishlist header ── */
.wishlist-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.wishlist-head .wishlist-section-lbl { margin-bottom: 0; }
.btn-share-wishlist {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 14px;
  border-radius: 8px;
  border: 0.5px solid var(--border-hi);
  background: transparent;
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
}
.btn-share-wishlist:hover { border-color: var(--amber); color: var(--amber-light); }

/* ── Sticky header+toolbar on mobile ── */
.sticky-top {
  position: sticky;
  top: 0;
  z-index: 100;
  background: var(--bg);
}

/* ── View toggle ── */
.view-toggle-row {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 12px;
}
.view-toggle-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  border-radius: 6px;
  background: transparent;
  border: 0.5px solid var(--border);
  color: var(--text-secondary);
  font-family: 'Inter', sans-serif;
  font-size: 0.72rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s;
}
.view-toggle-btn:hover { border-color: var(--border-hi); color: var(--text-primary); }
@media (pointer: coarse) {
  .view-toggle-btn { min-height: 40px; padding: 0 14px; font-size: 0.8rem; }
}
.view-toggle-btn.active {
  background: rgba(200, 130, 42, 0.1);
  border-color: var(--amber);
  color: var(--amber-light);
}

/* ── Filter bar ── */
.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 10px 24px;
  border-bottom: 0.5px solid var(--border);
  background: rgba(200,130,42,0.03);
}
.filter-select {
  padding: 5px 10px;
  border-radius: 6px;
  border: 0.5px solid var(--border);
  background: var(--bg-card);
  color: var(--text-primary);
  font-size: 0.72rem;
  font-family: 'Inter', sans-serif;
  cursor: pointer;
  outline: none;
  max-width: 160px;
}
.filter-select:focus { border-color: var(--amber); }
.filter-select option { background: var(--bg-modal); color: var(--text-primary); }
.filter-sort-group {
  display: flex;
  align-items: center;
  gap: 4px;
}
.btn-sort-dir {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: 0.5px solid var(--border);
  background: var(--bg-card);
  color: var(--text-secondary);
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
  flex-shrink: 0;
}
.btn-sort-dir:hover { border-color: var(--amber); color: var(--amber); }
.btn-clear-filters {
  margin-left: auto;
  padding: 5px 12px;
  border-radius: 6px;
  border: 0.5px solid rgba(200,130,42,0.3);
  background: transparent;
  color: var(--amber-light);
  font-size: 0.7rem;
  font-family: 'Inter', sans-serif;
  cursor: pointer;
  transition: all 0.15s;
}
.btn-clear-filters:hover { background: rgba(200,130,42,0.1); color: var(--amber); }

/* ── Trash divider ── */
.trash-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 32px 0 16px;
  padding: 0 4px;
  color: var(--peat-light);
  font-size: 0.65rem;
  font-family: 'JetBrains Mono', monospace;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: 0.5;
}
.trash-divider::before,
.trash-divider::after { content: ''; flex: 1; height: 1px; background: var(--border); }
.trash-grid { opacity: 0.85; }

/* ── Wishlist two-column ── */
.wishlist-layout {
  display: grid;
  grid-template-columns: 1fr 260px;
  gap: 24px;
  align-items: start;
}
.wishlist-col { min-width: 0; }
.wishlist-grid {
  grid-template-columns: repeat(3, minmax(0, 255px)) !important;
}
.recs-col {
  position: sticky;
  top: 70px;
}

/* ── FAB ── */
.fab-wrap {
  position: fixed;
  bottom: 2rem;
  right: 2rem;
  z-index: 300;
  display: flex;
  flex-direction: column-reverse;
  align-items: flex-end;
  gap: 8px;
}
/* FAB is only for mobile — desktop uses the toolbar Add Entry button */
@media (min-width: 769px) {
  .fab-wrap { display: none; }
}
.fab {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--amber);
  color: #fff;
  border: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 4px 20px rgba(200, 130, 42, 0.45);
  transition: background 0.18s, transform 0.18s, box-shadow 0.18s;
  flex-shrink: 0;
}
.fab:hover {
  background: var(--amber-light);
  transform: translateY(-2px) scale(1.06);
  box-shadow: 0 6px 24px rgba(200, 130, 42, 0.55);
}
.fab:active { transform: scale(0.96); }
.fab-menu {
  background: var(--bg-modal);
  border: 0.5px solid var(--border-hi);
  border-radius: 10px;
  box-shadow: var(--shadow-modal);
  overflow: hidden;
  min-width: 190px;
}
.fab-menu-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  width: 100%;
  padding: 11px 14px;
  background: none;
  border: none;
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--text-secondary);
  cursor: pointer;
  transition: background 0.12s, color 0.12s;
  font-family: 'Inter', sans-serif;
  text-align: left;
}
.fab-menu-label {
  flex: 1 1 auto;
  min-width: 0;
  line-height: 1.3;
  white-space: normal;
}
.fab-menu-item:hover { background: rgba(200,130,42,0.08); color: var(--text-primary); }
.fab-menu-item svg {
  margin-top: 1px;
  flex-shrink: 0;
}
.fab-menu-item + .fab-menu-item { border-top: 0.5px solid var(--border); }

/* FAB menu transition */
.fab-menu-enter-active { transition: opacity 0.15s, transform 0.15s; }
.fab-menu-leave-active { transition: opacity 0.1s, transform 0.1s; }
.fab-menu-enter-from,
.fab-menu-leave-to { opacity: 0; transform: scale(0.92) translateY(8px); }

/* ── Responsive ── */
@media (max-width: 1100px) {
  .wishlist-layout { grid-template-columns: 1fr; }
  /* Single column: recommendations lead (as a swipeable row), wishlist follows. */
  .recs-col { position: static; order: -1; min-width: 0; }
  .wishlist-grid { grid-template-columns: repeat(2, minmax(0, 255px)) !important; }
}
@media (max-width: 768px) {
  .fab-wrap { bottom: calc(64px + env(safe-area-inset-bottom) + 1rem); }
}
@media (max-width: 680px) {
  .filter-bar { padding: 8px 12px; gap: 6px; }
  .filter-select { max-width: 100%; flex: 1 1 40%; }
  .btn-clear-filters { margin-left: 0; width: 100%; text-align: center; }
}
@media (max-width: 600px) {
  .wishlist-grid { grid-template-columns: 1fr !important; }
}
</style>
