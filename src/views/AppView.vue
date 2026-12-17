<template>
  <!-- Auth screen -->
  <div v-if="!currentUser" style="position:fixed;inset:0;z-index:500;background:var(--peat);display:flex;align-items:center;justify-content:center;">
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
            aria-label="Timeline"
          ><CalendarIcon :size="13" aria-hidden="true" /> {{ t.timeline }}</button>
        </div>

        <div v-if="activeItems.length > 0 && syncStatus !== 'loading' && activeList !== 'feed' && activeList !== 'stats' && viewMode !== 'timeline'" class="result-count" role="status">
          {{ t.resultWhiskies(activeItems.length) }}
          <button v-if="isFiltering" class="result-count-clear" @click="clearSearchAndFilters">{{ t.clearSearchFilters }}</button>
        </div>

        <!-- ── Wishlist: two-column layout ── -->
        <div v-if="activeList === 'wishlist'" class="wishlist-layout">
          <div class="wishlist-col">
            <div class="wishlist-section-lbl"><SparklesIcon :size="12" style="display:inline;vertical-align:middle;margin-right:5px;" />{{ t.wishlist }}</div>
            <div class="whisky-grid wishlist-grid">
              <div class="error-grid" v-if="syncStatus === 'error'" role="alert">
                <div class="error-text">{{ t.loadFailed }}</div>
                <button class="btn-retry" @click="reload">{{ t.tryAgain }}</button>
              </div>
              <div class="empty-grid" v-else-if="activeItems.length === 0 && syncStatus !== 'loading' && isFiltering">
                <div class="empty-icon"><SparklesIcon :size="36" /></div>
                <div class="empty-text">{{ t.noMatchesTitle }}</div>
                <div class="empty-sub">{{ t.noMatchesBody }}</div>
                <button class="btn-t btn-outline" @click="clearSearchAndFilters">{{ t.clearSearchFilters }}</button>
              </div>
              <div class="empty-grid" v-else-if="activeItems.length === 0 && syncStatus !== 'loading'">
                <div class="empty-icon"><SparklesIcon :size="36" /></div>
                <div class="empty-text">{{ t.emptyWishlist }}</div>
                <div class="empty-ctas">
                  <button class="btn-t btn-primary" @click="openAddModal"><PlusIcon :size="14" /> {{ t.addToWishlistBtn }}</button>
                  <button class="btn-t btn-outline" @click="scanOpen = true"><CameraIcon :size="14" /> {{ t.scanBottle }}</button>
                </div>
              </div>
              <div class="skeleton-grid" v-else-if="activeItems.length === 0" role="status" :aria-label="t.loading">
                <div v-for="n in 6" :key="n" class="skeleton-card" aria-hidden="true"><div class="sk-photo"></div><div class="sk-line"></div><div class="sk-line sk-short"></div></div>
                <span class="sr-only">{{ t.loading }}</span>
              </div>
              <WhiskyCard
                v-for="w in visibleItems"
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
            <button v-if="visibleItems.length < activeItems.length" class="btn-t btn-outline show-more-btn" @click="displayLimit += 60">{{ t.showMore }} ({{ activeItems.length - visibleItems.length }})</button>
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
          <template v-if="syncStatus === 'error'">
            <div class="error-grid" role="alert">
              <div class="error-text">{{ t.loadFailed }}</div>
              <button class="btn-retry" @click="reload">{{ t.tryAgain }}</button>
            </div>
          </template>
          <template v-else-if="activeItems.length === 0 && syncStatus !== 'loading' && isFiltering">
            <div class="empty-grid">
              <div class="empty-icon"><GlassWaterIcon :size="36" /></div>
              <div class="empty-text">{{ t.noMatchesTitle }}</div>
              <div class="empty-sub">{{ t.noMatchesBody }}</div>
              <button class="btn-t btn-outline" @click="clearSearchAndFilters">{{ t.clearSearchFilters }}</button>
            </div>
          </template>
          <template v-else-if="activeItems.length === 0 && syncStatus !== 'loading'">
            <div class="empty-grid">
              <div class="empty-icon"><GlassWaterIcon :size="36" /></div>
              <div class="empty-text">{{ t.emptyJournal }}</div>
              <div class="get-started">
                <div class="get-started-title">{{ t.getStartedTitle }}</div>
                <div class="empty-ctas">
                  <button class="btn-t btn-primary" @click="openAddModal"><PlusIcon :size="14" /> {{ t.getStartedAdd }}</button>
                  <button class="btn-t btn-outline" @click="scanOpen = true"><CameraIcon :size="14" /> {{ t.getStartedScan }}</button>
                  <button class="btn-t btn-outline" @click="dispatchImportCsv">{{ t.getStartedImport }}</button>
                </div>
              </div>
            </div>
          </template>
          <template v-else-if="activeItems.length === 0">
            <div class="skeleton-grid" role="status" :aria-label="t.loading">
              <div v-for="n in 6" :key="n" class="skeleton-card" aria-hidden="true"><div class="sk-photo"></div><div class="sk-line"></div><div class="sk-line sk-short"></div></div>
              <span class="sr-only">{{ t.loading }}</span>
            </div>
          </template>
          <WhiskyCard
            v-for="w in visibleItems"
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

        <button v-if="activeList === 'journal' && viewMode !== 'timeline' && visibleItems.length < activeItems.length" class="btn-t btn-outline show-more-btn" @click="displayLimit += 60">{{ t.showMore }} ({{ activeItems.length - visibleItems.length }})</button>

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

    <!-- ── Compare selection bar (appears as soon as something is selected) ── -->
    <div v-if="selected.length > 0 && activeList === 'journal'" class="selection-bar" role="status">
      <span class="selection-bar-text">{{ selected.length }} {{ t.selected }}<template v-if="selected.length < 2"> · {{ t.pickMoreToCompare(2 - selected.length) }}</template></span>
      <button class="btn-t btn-primary" :disabled="selected.length < 2" @click="compareOpen = true">{{ t.compare }}</button>
      <button class="btn-t btn-outline" @click="clearSelected">{{ t.clearSelected }}</button>
    </div>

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
            <span class="fab-menu-label">{{ t.searchCatalogue }}<span v-if="fabLastPath === 'catalogue'" class="last-used-tag">{{ t.lastUsed }}</span></span>
          </button>
          <button class="fab-menu-item" @click.stop="chooseFab('scan')" role="menuitem">
            <CameraIcon :size="14" aria-hidden="true" />
            <span class="fab-menu-label">{{ t.scanBottle }}<span v-if="fabLastPath === 'scan'" class="last-used-tag">{{ t.lastUsed }}</span></span>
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
      @close="modalOpen = false; scanPrefill = null; quickLogMode = false; selectedWhiskyId = ''"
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
      @close="scanOpen = false"
      @identified="onScanIdentified"
    />

  </div>
</template>

<script setup>
import { storage } from '../lib/storage.js'
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth, currentUser } from '../composables/useAuth.js'
import { useWhiskies, journal, wishlist, trash, dramLogs } from '../composables/useWhiskies.js'
import { myFollowers } from '../composables/useSubscriptions.js'
import { loadEarnedBadges, checkBadges } from '../composables/useBadges.js'
import { usePhoto } from '../composables/usePhoto.js'
import { useToast } from '../composables/useToast.js'
import { useConfirm } from '../composables/useConfirm.js'
import { track } from '../lib/analytics.js'
import { guestItems, guestClear } from '../lib/guestWishlist.js'
import { useI18n, detectLocale } from '../composables/useI18n.js'
import { searchQuery } from '../composables/useSearch.js'
import { COLOR_HEX } from '../lib/constants.js'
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
} from 'lucide-vue-next'

import AuthBox             from '../components/AuthBox.vue'
import AppHeader           from '../components/AppHeader.vue'
import AppToolbar          from '../components/AppToolbar.vue'
import AppSidebar          from '../components/AppSidebar.vue'
import WhiskyCard          from '../components/WhiskyCard.vue'
import WhiskyModal         from '../components/WhiskyModal.vue'
import ComparePanel        from '../components/ComparePanel.vue'
import ShareModal          from '../components/ShareModal.vue'
import PostSaveSharePrompt from '../components/PostSaveSharePrompt.vue'
import ScanModal           from '../components/ScanModal.vue'
import RecommendationsPanel from '../components/RecommendationsPanel.vue'
import TimelinePanel       from '../components/TimelinePanel.vue'
import FeedPanel           from '../components/FeedPanel.vue'

const { getSession } = useAuth()
const { loadWhiskies, whiskies, syncStatus, deleteWhisky, insertWhisky, moveToJournal, moveToTrash, restoreFromTrash } = useWhiskies()
const { deletePhoto } = usePhoto()
const { toast, toastAction } = useToast()
const { confirmAction } = useConfirm()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

// Deep-linkable state: tab/view/search/filters live in the URL query
// (and view/tab are mirrored to localStorage for plain /app visits),
// so refresh, back-button and shared links restore the same screen.
const VALID_TABS = ['journal', 'wishlist', 'feed']
const VALID_VIEWS = ['gallery', 'list', 'timeline']
function initialTab() {
  const q = route.query.tab || route.query.list
  if (VALID_TABS.includes(q)) return q
  const saved = storage.get('dj_tab')
  return VALID_TABS.includes(saved) ? saved : 'journal'
}
function initialView() {
  if (VALID_VIEWS.includes(route.query.view)) return route.query.view
  const saved = storage.get('dj_view')
  if (VALID_VIEWS.includes(saved)) return saved
  // First visit on a phone: compact list rows beat tall gallery cards.
  return (typeof window !== 'undefined' && window.innerWidth <= 680) ? 'list' : 'gallery'
}
if (route.query.q && typeof searchQuery.value === 'string') searchQuery.value = String(route.query.q)

const activeList    = ref(initialTab())
const selected      = ref([])
const compareOpen   = ref(false)
const modalOpen     = ref(false)
const editingWhisky = ref(null)
const isViewMode    = ref(false)
const shareModalWhisky = ref(null)
const shareModalInitialTab = ref('send')
const sharePromptWhisky = ref(null)
const selectedWhiskyId = ref(String(route.query.whisky || ''))
const scanOpen      = ref(false)
const scanPrefill   = ref(null)
const viewMode      = ref(initialView()) // 'gallery' | 'list' | 'timeline'
const quickLogMode   = ref(false)

// FAB
const fabOpen = ref(false)
const fabWrap = ref(null)
const showFab = computed(() => activeList.value !== 'feed' && activeList.value !== 'stats')

const fabLastPath = ref(storage.get('dj_add_path') || '')
function chooseFab(action) {
  fabOpen.value = false
  fabLastPath.value = action === 'add' ? 'catalogue' : 'scan'
  storage.set('dj_add_path', fabLastPath.value)
  track('add_path', { path: fabLastPath.value, surface: 'fab' })
  if (action === 'add') openAddModal()
  else scanOpen.value = true
}

function onFabClickOutside(e) {
  if (fabWrap.value && !fabWrap.value.contains(e.target)) fabOpen.value = false
}

onMounted(() => {
  document.addEventListener('click', onFabClickOutside)
  document.addEventListener('keydown', onGlobalKeydown)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onFabClickOutside)
  document.removeEventListener('keydown', onGlobalKeydown)
})

watch(activeList, () => {
  fabOpen.value = false
})

// ── Filters ──────────────────────────────────────────────────────────────────
const hasQueryFilters = Boolean(route.query.country || route.query.region || route.query.distillery || route.query.age)
const filtersOpen      = ref(hasQueryFilters)
const filterCountry    = ref(String(route.query.country || ''))
const filterRegion     = ref(String(route.query.region || ''))
const filterDistillery = ref(String(route.query.distillery || ''))
const filterAge        = ref(String(route.query.age || ''))
const sortBy           = ref(['date', 'rating', 'name'].includes(route.query.sort) ? route.query.sort : 'date')
const sortDir          = ref(route.query.dir === 'asc' ? 'asc' : 'desc')

// Reflect state in the URL (debounced) so views are shareable/restorable.
let syncTimer = null
watch([activeList, viewMode, searchQuery, filterCountry, filterRegion, filterDistillery, filterAge, sortBy, sortDir], () => {
  displayLimit.value = 60
  storage.set('dj_tab', activeList.value)
  storage.set('dj_view', viewMode.value)
  if (!currentUser.value) return // don't clobber ?auth=/returnTo= before login
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => {
    const q = {}
    if (activeList.value !== 'journal') q.tab = activeList.value
    if (viewMode.value !== 'gallery') q.view = viewMode.value
    if (searchQuery.value.trim()) q.q = searchQuery.value.trim()
    if (filterCountry.value) q.country = filterCountry.value
    if (filterRegion.value) q.region = filterRegion.value
    if (filterDistillery.value) q.distillery = filterDistillery.value
    if (filterAge.value) q.age = filterAge.value
    if (sortBy.value !== 'date') q.sort = sortBy.value
    if (sortDir.value !== 'desc') q.dir = sortDir.value
    if (selectedWhiskyId.value) q.whisky = selectedWhiskyId.value
    if (JSON.stringify(route.query) !== JSON.stringify(q)) {
      router.replace({ path: '/app', query: q }).catch(() => {})
    }
  }, 250)
})

// External deep links (e.g. a country row in Stats) land as query changes:
// adopt them into the filter refs so the Journal actually filters.
watch(() => route.query, (q) => {
  if (!currentUser.value) return
  if (q.tab && VALID_TABS.includes(q.tab)) activeList.value = q.tab
  if (q.view && VALID_VIEWS.includes(q.view)) viewMode.value = q.view
  if (typeof q.q === 'string') searchQuery.value = q.q
  if (typeof q.country === 'string') filterCountry.value = q.country
  if (typeof q.region === 'string') filterRegion.value = q.region
  if (typeof q.distillery === 'string') filterDistillery.value = q.distillery
  if (typeof q.age === 'string') filterAge.value = q.age
  if (typeof q.whisky === 'string') {
    selectedWhiskyId.value = q.whisky
    const w = whiskies.value.find(x => String(x.id) === q.whisky)
    if (w && !modalOpen.value) openViewModal(w)
  }
})

const isFiltering = computed(() =>
  Boolean(searchQuery.value?.trim()) ||
  [filterCountry.value, filterRegion.value, filterDistillery.value, filterAge.value].some(Boolean)
)

function clearSearchAndFilters() {
  searchQuery.value = ''
  clearFilters()
}

function dispatchImportCsv() {
  window.dispatchEvent(new CustomEvent('dj:import-csv'))
}

function onScanIdentified(prefill) {
  scanOpen.value = false
  editingWhisky.value = null
  isViewMode.value = false
  quickLogMode.value = false
  scanPrefill.value = prefill
  modalOpen.value = true
}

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
const displayLimit = ref(60)
const visibleItems = computed(() => activeItems.value.slice(0, displayLimit.value))

const selectedWhiskies = computed(() =>
  selected.value.map(id => journal.value.find(w => w.id === id)).filter(Boolean)
)

let badgeWatcherActive = false

async function initUserData() {
  await loadWhiskies()
  await loadEarnedBadges()
  await checkBadges()
  const guest = guestItems()
  if (guest.length && currentUser.value) {
    let ok = 0
    for (const [i, fields] of guest.entries()) {
      try { await insertWhisky({ id: Date.now() + i, ...fields, list: 'wishlist' }); ok++ } catch {}
    }
    guestClear()
    if (ok > 0) { toast(t.value.guestImported(ok)); track('guest_imported', { count: ok }) }
  }
  const wid = route.query.whisky
  if (wid) {
    const w = whiskies.value.find(x => String(x.id) === String(wid))
    if (w) openViewModal(w)
  }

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

onMounted(async () => {
  track('app_open', { tab: activeList.value })
  // Detect locale from browser/IP for first-time visitors (no-op if already set)
  if (!storage.get('dj_locale')) detectLocale()

  const session = await getSession()
  if (session) {
    await initUserData()
  }
})

// Handle login that happens after the component is already mounted
// (onMounted ran while user was on the login screen, so getSession() returned null)
watch(currentUser, async (newUser, oldUser) => {
  if (newUser && !oldUser) {
    // Arrived from a share link while logged out: honour returnTo so the
    // user lands back on the dram/wishlist they wanted to import.
    const returnTo = route.query.returnTo
    if (typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//') && !returnTo.startsWith('/app')) {
      await router.replace(returnTo)
      return
    }
    await initUserData()
  }
})

function setActiveList(list) {
  // Switching tabs preserves search/filters/selection instead of silently
  // discarding the user's working context.
  activeList.value = list
  fabOpen.value = false
}

// "/" focuses search from anywhere (unless already typing somewhere).
function onGlobalKeydown(e) {
  if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
  const tag = document.activeElement?.tagName
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || document.activeElement?.isContentEditable) return
  const input = document.querySelector('.toolbar-search-input')
  if (input) { e.preventDefault(); input.focus(); input.select?.() }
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
  if (compareOpen.value) track('compare_created', { count: selected.value.length })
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
    if (w?.id != null) selectedWhiskyId.value = String(w.id)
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
  shareModalInitialTab.value = 'send'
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
    if (!(await confirmAction({ message: t.value.confirmDeleteWishlist(w.name), confirmLabel: t.value.deletePermanently, danger: true }))) return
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
  // Journal delete is reversible (trash), so skip the modal confirm and
  // offer Undo in the toast instead — one tap, fully recoverable.
  try {
    await moveToTrash(w.id)
    selected.value = selected.value.filter(id => id !== w.id)
    toastAction(t.value.trashMoved(w.name), {
      actionLabel: t.value.undo,
      onAction: () => doRestore(w),
    })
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
  if (!(await confirmAction({ message: t.value.confirmHardDelete(w.name), confirmLabel: t.value.deletePermanently, danger: true }))) return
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

function onSaved(w) {
  track('whisky_saved', { isFirst: journal.value.length <= 1, list: w.list || activeList.value, editing: !!editingWhisky.value })
  modalOpen.value = false
  selectedWhiskyId.value = ''
  quickLogMode.value = false
  toast(editingWhisky.value ? t.value.whiskyUpdated(w.name) : t.value.whiskyAdded(w.name))
  if (!editingWhisky.value && (w.list || activeList.value) === 'journal' && storage.get('dj_no_share_prompt') !== '1') {
    // Don't hijack every save forever — prompt at most 3 times, then stop.
    const shown = parseInt(storage.get('dj_share_prompts_shown') || '0', 10) || 0
    if (shown < 3) {
      storage.set('dj_share_prompts_shown', String(shown + 1))
      sharePromptWhisky.value = w
    }
  }
}
</script>

<style scoped>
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
  font-size:0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s;
}
.view-toggle-btn:hover { border-color: var(--border-hi); color: var(--text-primary); }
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
  font-size:0.75rem;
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
  font-size:0.75rem;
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
  font-size:0.75rem;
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

/* ── Result count / empty actions / skeletons / selection bar ── */
.show-more-btn { margin: 18px auto 0; display: flex; }
.last-used-tag { margin-left: 8px; font-size: 0.72rem; color: var(--amber-light); border: 0.5px solid var(--border-hi); border-radius: 999px; padding: 1px 7px; }
.result-count {
  display: flex; align-items: center; gap: 10px;
  font-size: 0.78rem; color: var(--text-secondary); margin-bottom: 12px;
}
.result-count-clear {
  background: none; border: none; color: var(--amber-light); cursor: pointer;
  font: inherit; text-decoration: underline; padding: 0;
}
.empty-sub { font-size: 0.82rem; color: var(--text-secondary); max-width: 380px; text-align: center; }
.empty-ctas { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.get-started { display: flex; flex-direction: column; align-items: center; gap: 12px; }
.get-started-title { font-size:0.75rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--amber-light); }
.skeleton-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(255px, 1fr)); gap: 18px; }
.skeleton-card { border: 0.5px solid var(--border); border-radius: var(--radius-lg, 16px); padding: 14px; display: flex; flex-direction: column; gap: 10px; background: var(--bg-card); }
.sk-photo { height: 130px; border-radius: var(--radius-md, 10px); background: var(--bg-bar-track); }
.sk-line { height: 12px; border-radius: 6px; background: var(--bg-bar-track); }
.sk-short { width: 55%; }
.skeleton-card { animation: sk-pulse 1.4s ease-in-out infinite; }
@keyframes sk-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
.selection-bar {
  position: fixed; left: 50%; transform: translateX(-50%);
  bottom: calc(24px + env(safe-area-inset-bottom));
  z-index: 350; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center;
  background: var(--bg-modal); border: 0.5px solid var(--border-hi); border-radius: 999px;
  padding: 8px 10px 8px 18px; box-shadow: var(--shadow-modal);
  max-width: calc(100vw - 24px);
}
.selection-bar-text { font-size: 0.8rem; font-weight: 600; color: var(--text-primary); white-space: nowrap; }
@media (max-width: 768px) {
  .selection-bar { bottom: calc(76px + env(safe-area-inset-bottom)); }
}

/* ── Responsive ── */
@media (max-width: 1100px) {
  .wishlist-layout { grid-template-columns: 1fr; }
  .recs-col { position: static; }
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
