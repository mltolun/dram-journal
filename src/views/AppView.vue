<template>
  <!-- Auth screen -->
  <!-- Session still being read from storage: don't flash the sign-in form at signed-in users -->
  <div v-if="!currentUser && !sessionChecked" class="auth-screen auth-screen--checking" role="status">
    <span class="auth-checking-label">{{ t.loading }}</span>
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
        <div v-if="activeList === 'journal' || activeList === 'wishlist'" class="view-toggle-row">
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
            v-if="activeList === 'journal'"
            class="view-toggle-btn"
            :class="{ active: viewMode === 'timeline' }"
            @click="viewMode = 'timeline'"
            :aria-pressed="viewMode === 'timeline'"
            :aria-label="t.timeline"
          ><CalendarIcon :size="13" aria-hidden="true" /> {{ t.timeline }}</button>
        </div>

        <!-- ── Streak + next badge (phones; desktop shows these in the sidebar) ── -->
        <ProgressStrip v-if="activeList === 'journal'" />
        <NextBestAction v-if="activeList === 'journal' && journal.length > 0 && syncStatus !== 'loading'" />
        <FirstRunChecklist v-if="activeList === 'journal' && syncStatus !== 'loading' && !loadError" />
        <div v-if="activeItems.length > 0 && syncStatus !== 'loading' && activeList !== 'feed' && activeList !== 'stats' && viewMode !== 'timeline'" class="result-count" role="status">
          {{ t.resultWhiskies(activeItems.length) }}
          <button v-if="isFiltering" class="result-count-clear" @click="clearSearchAndFilters">{{ t.clearSearchFilters }}</button>
        </div>

        <!-- Taste Twins nudge for eligible private users -->
        <div v-if="showTasteNudge" class="taste-nudge" role="region" :aria-label="t.tasteTwinsTitle">
          <span class="taste-nudge-icon" aria-hidden="true"><SparklesIcon :size="18" /></span>
          <div class="taste-nudge-body">
            <div class="taste-nudge-title">{{ t.tasteNudgeTitle }}</div>
            <div class="taste-nudge-text">{{ t.tasteNudgeText }}</div>
          </div>
          <div class="taste-nudge-actions">
            <button type="button" class="taste-nudge-cta" @click="openTasteDiscovery">{{ t.tasteEnableDiscovery }}</button>
            <button type="button" class="taste-nudge-dismiss" :aria-label="t.close" :title="t.close" @click="dismissTasteNudge"><XIcon :size="14" /></button>
          </div>
        </div>

        <!-- ── Wishlist: two-column layout ── -->
        <div v-if="activeList === 'wishlist'" class="wishlist-layout">
          <div class="wishlist-col">
            <div class="wishlist-head">
              <div class="wishlist-section-lbl"><SparklesIcon :size="12" style="display:inline;vertical-align:middle;margin-right:5px;" />{{ t.wishlist }}</div>
              <button v-if="wishlist.length > 0" type="button" class="btn-share-wishlist" @click="wishlistShareOpen = true">
                <Share2Icon :size="14" aria-hidden="true" /> {{ t.shareWishlist }}
              </button>
            </div>
            <div class="whisky-grid wishlist-grid" :class="{ 'list-view': viewMode === 'list' }">
              <div class="error-grid" v-if="loadError" role="alert">
                <div class="error-text">{{ t.loadFailed }}</div>
                <button class="btn-retry" @click="reload">{{ t.tryAgain }}</button>
              </div>
              <div class="empty-grid empty-start" v-else-if="activeItems.length === 0 && syncStatus !== 'loading'">
                <div class="empty-start-icon"><SparklesIcon :size="30" aria-hidden="true" /></div>
                <template v-if="searchQuery.trim()">
                  <div class="empty-start-text">{{ t.noSearchMatches }}</div>
                  <button type="button" class="btn-t btn-outline" @click="searchQuery = ''">{{ t.clearSearchFilters }}</button>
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
                :compact="viewMode === 'list'"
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
          <template v-if="loadError">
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
                  <button type="button" class="empty-start-btn" @click="dispatchImportCsv">
                    {{ t.getStartedImport }}
                  </button>
                </div>
              </template>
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
        ref="fabBtn"
        @click.stop="toggleFab"
        :aria-label="t.logNewDram"
        :aria-expanded="fabOpen"
        aria-haspopup="menu"
      >
        <PlusIcon :size="22" aria-hidden="true" />
      </button>
      <transition name="fab-menu">
        <div v-if="fabOpen" class="fab-menu" role="menu" @keydown="onFabMenuKeydown" @focusout="onFabFocusOut">
          <button class="fab-menu-item" @click.stop="chooseFab('add')" role="menuitem">
            <SearchIcon :size="14" aria-hidden="true" />
            <span class="fab-menu-label">{{ t.searchCatalogue }}<span v-if="fabLastPath === 'catalogue'" class="last-used-tag">{{ t.lastUsed }}</span></span>
          </button>
          <button class="fab-menu-item" @click.stop="chooseFab('scan')" role="menuitem" :disabled="quotaReached">
            <CameraIcon :size="14" aria-hidden="true" />
            <span class="fab-menu-label">
              {{ t.scanBottle }}
              <span v-if="fabLastPath === 'scan'" class="last-used-tag">{{ t.lastUsed }}</span>
              <span v-if="!quotaReached" class="scan-quota-badge">{{ t.scansLeft(DAILY_SCAN_CAP - scansToday) }}</span>
              <span v-else class="scan-quota-badge scan-quota-badge--full">{{ t.dailyScanLimit }}</span>
            </span>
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
      @close="modalOpen = false; scanPrefill = null; quickLogMode = false; selectedWhiskyId = ''"
    />

    <ShareModal
      v-if="shareModalWhisky"
      :whisky="shareModalWhisky"
      :initial-tab="shareModalInitialTab"
      @close="closeShareModal"
    />

    <PostSaveSharePrompt
      v-if="sharePromptWhisky"
      :whisky="sharePromptWhisky"
      @share="launchShareFromPrompt"
      @close="closeSharePrompt"
    />

    <TasteTwinReveal
      v-if="tasteRevealOpen"
      @close="tasteRevealOpen = false"
      @open-twins="openTwinsFromReveal"
    />

    <ScanModal
      v-if="scanOpen"
      :list="activeList"
      @saved="onScanSaved"
      @close="scanOpen = false"
      @identified="onScanIdentified"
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
import { sb } from '../lib/supabase.js'
import { useRoute, useRouter } from 'vue-router'
import { useAuth, currentUser } from '../composables/useAuth.js'
import { useWhiskies, journal, wishlist, trash, dramLogs } from '../composables/useWhiskies.js'
import { myFollowers } from '../composables/useSubscriptions.js'
import { loadEarnedBadges, checkBadges } from '../composables/useBadges.js'
import { usePhoto } from '../composables/usePhoto.js'
import { useToast } from '../composables/useToast.js'
import { useConfirm } from '../composables/useConfirm.js'
import { track } from '../lib/analytics.js'
import { guestItems, guestClear, guestReplace } from '../lib/guestWishlist.js'
import { useI18n, detectLocale } from '../composables/useI18n.js'
import { searchQuery } from '../composables/useSearch.js'
import { COLOR_HEX } from '../lib/constants.js'
import { statsOpen, subsOpen, featureOpen, inboxOpen, emailPrefsOpen } from '../composables/usePanels.js'
import { takePendingImport } from '../lib/pendingImport.js'
import { tasteEvidence, isMilestone } from '../lib/tasteMatches.js'
import { useTasteMatches } from '../composables/useTasteMatches.js'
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
  X as XIcon,
} from 'lucide-vue-next'

import AuthBox             from '../components/AuthBox.vue'
import AppHeader           from '../components/AppHeader.vue'
import AppToolbar          from '../components/AppToolbar.vue'
import AppSidebar          from '../components/AppSidebar.vue'
import WhiskyCard          from '../components/WhiskyCard.vue'
import WhiskyModal         from '../components/WhiskyModal.vue'
import PostSaveSharePrompt from '../components/PostSaveSharePrompt.vue'
import ProgressStrip       from '../components/ProgressStrip.vue'
import FirstRunChecklist   from '../components/FirstRunChecklist.vue'
import NextBestAction     from '../components/NextBestAction.vue'

// Opened on demand — kept out of the initial /app download.
const ComparePanel         = defineAsyncComponent(() => import('../components/ComparePanel.vue'))
const ShareModal           = defineAsyncComponent(() => import('../components/ShareModal.vue'))
const ScanModal            = defineAsyncComponent(() => import('../components/ScanModal.vue'))
const RecommendationsPanel = defineAsyncComponent(() => import('../components/RecommendationsPanel.vue'))
const TimelinePanel        = defineAsyncComponent(() => import('../components/TimelinePanel.vue'))
const FeedPanel            = defineAsyncComponent(() => import('../components/FeedPanel.vue'))
const WishlistShareModal   = defineAsyncComponent(() => import('../components/WishlistShareModal.vue'))
const TasteTwinReveal      = defineAsyncComponent(() => import('../components/TasteTwinReveal.vue'))
const EmailPrefsPanel      = defineAsyncComponent(() => import('../components/EmailPrefsPanel.vue'))

const { getSession } = useAuth()
 const { loadWhiskies, whiskies, syncStatus, loadError, deleteWhisky, insertWhisky, moveToJournal, moveToTrash, restoreFromTrash } = useWhiskies()
const { deletePhoto } = usePhoto()
const { toast, toastAction, actionToasts } = useToast()
const { confirmAction } = useConfirm()
const { discoveryMode } = useTasteMatches()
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
const tasteRevealOpen = ref(false)
const pendingTasteReveal = ref(false)
const nudgeDismissed = ref(storage.get('dj_taste_nudge_dismissed') === '1')
const selectedWhiskyId = ref(String(route.query.whisky || ''))
const scanOpen      = ref(false)
const scanPrefill   = ref(null)
const viewMode      = ref(initialView()) // 'gallery' | 'list' | 'timeline'
const quickLogMode   = ref(false)
const wishlistShareOpen = ref(false)
const sessionChecked = ref(false)

// Scan quota (mirrors ScanModal.DAILY_CAP) so the FAB/toolbar can show
// remaining scans before the user opens the scanner.
const DAILY_SCAN_CAP = 20
const scansToday = ref(0)
const quotaReached = computed(() => scansToday.value >= DAILY_SCAN_CAP)

async function fetchScansToday() {
  if (!currentUser.value?.id) return
  const today = new Date().toISOString().split('T')[0]
  try {
    const { count, error } = await sb
      .from('scan_log')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', currentUser.value.id)
      .gte('created_at', today)
    if (error) throw error
    scansToday.value = count ?? 0
  } catch (e) {
    console.warn('[scan quota] could not load daily count:', e?.message)
  }
}

// FAB
const fabOpen = ref(false)
const fabWrap = ref(null)
const fabBtn = ref(null)
async function toggleFab() {
  fabOpen.value = !fabOpen.value
  if (fabOpen.value) {
    await nextTick()
    fabWrap.value?.querySelector('.fab-menu-item')?.focus()
  }
}
function onFabMenuKeydown(e) {
  if (e.key === 'Escape') {
    e.preventDefault()
    fabOpen.value = false
    fabBtn.value?.focus()
  }
}
function onFabFocusOut(e) {
  if (fabOpen.value && e.relatedTarget && !fabWrap.value?.contains(e.relatedTarget)) fabOpen.value = false
}
// Hide on feed/stats, while a compare selection bar is up, and while an
// actionable toast (e.g. Undo) occupies the same bottom corner on mobile.
const showFab = computed(() => activeList.value !== 'feed' && activeList.value !== 'stats' && selected.value.length === 0 && actionToasts.value.length === 0)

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
  window.addEventListener('dj:open-add', openAddModal)
  window.addEventListener('dj:open-friends', onOpenFriendsEvent)
  window.addEventListener('dj:open-whisky', onOpenWhiskyEvent)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onFabClickOutside)
  document.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('dj:open-add', openAddModal)
  window.removeEventListener('dj:open-friends', onOpenFriendsEvent)
  window.removeEventListener('dj:open-whisky', onOpenWhiskyEvent)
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
  // A deep link that sets a filter (e.g. Stats → country pushes only
  // {tab, country}) must clear the downstream filters it omits — otherwise
  // stale refs survive and the sync watcher writes them straight back,
  // making the jump look broken.
  if (typeof q.country === 'string') {
    filterCountry.value = q.country
    if (typeof q.region !== 'string') filterRegion.value = ''
    if (typeof q.distillery !== 'string') filterDistillery.value = ''
    if (typeof q.age !== 'string') filterAge.value = ''
    if (typeof q.q !== 'string') searchQuery.value = ''
  }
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

// Engagement nudge: only for eligible private users on the journal view,
// dismissible for good (re-showing would read as nagging).
const tasteEvidenceState = computed(() => tasteEvidence(whiskies.value))
const showTasteNudge = computed(() =>
  Boolean(currentUser.value)
  && discoveryMode.value === 'private'
  && !nudgeDismissed.value
  && !tasteRevealOpen.value
  && !modalOpen.value
  && activeList.value === 'journal'
  && viewMode.value !== 'timeline'
  && syncStatus.value !== 'loading'
  && tasteEvidenceState.value.enough
)

function openTasteDiscovery() {
  subsOpen.value = true
  track('taste_nudge_opened', {})
}

function dismissTasteNudge() {
  nudgeDismissed.value = true
  storage.set('dj_taste_nudge_dismissed', '1')
  track('taste_nudge_dismissed', {})
}

function onOpenFriendsEvent() {
  modalOpen.value = false
  sharePromptWhisky.value = null
  shareModalWhisky.value = null
  subsOpen.value = true
}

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
  // Cascade with country/region/distillery so offered ages can actually match.
  const pool = filterDistillery.value
    ? afterCountryAndRegion.value.filter(w => w.distillery === filterDistillery.value)
    : afterCountryAndRegion.value
  pool.forEach(w => {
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
    // Respect the sort-direction toggle: newest first by default, oldest
    // first when ascending — otherwise the control silently does nothing here.
    .sort((a, b) => (sortDir.value === 'asc' ? 1 : -1) * (new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime()))
  })

  // Filters only — sort is a separate control and must not inflate the count
  // or be silently reset by "clear filters".
  const activeFilterCount = computed(() =>
    [filterCountry, filterRegion, filterDistillery, filterAge]
      .filter(f => f.value !== '').length
  )

function clearFilters() {
  filterCountry.value = filterRegion.value = filterDistillery.value = filterAge.value = ''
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
let initInFlight = null

// Mount and the auth watcher can both ask for this; they share one run.
function initUserData() {
  if (!initInFlight) initInFlight = doInitUserData().finally(() => { initInFlight = null })
  return initInFlight
}

async function doInitUserData() {
  await Promise.all([loadWhiskies(), loadEarnedBadges()])
  await checkBadges()
  const guest = guestItems()
  if (guest.length && currentUser.value) {
    let ok = 0
    const failedItems = []
    for (const [i, item] of guest.entries()) {
      const { _savedAt, ...fields } = item
      try { await insertWhisky({ id: Date.now() + i, ...fields, list: 'wishlist' }); ok++ }
      catch (e) {
        // Duplicates are done; anything else stays on the device for a retry
        // instead of being silently cleared with the successes.
        if (e?.code !== 'already-exists') failedItems.push(item)
      }
    }
    if (failedItems.length) guestReplace(failedItems)
    else guestClear()
    if (ok > 0) track('guest_imported', { count: ok })
    if (failedItems.length) {
      // Failure notice wins over the plain success message (it includes ok count).
      toast(t.value.guestImportPartial(ok, failedItems.length))
    } else if (ok > 0) {
      toast(t.value.guestImported(ok))
    }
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
  // Attribution params come from the e-mail senders (withCampaign in
  // scripts/lib/email-prefs.js). Strip them and record the arrival so the
  // e-mail funnel can be joined to in-app actions.
  if (route.query.open !== undefined || route.query.auth !== undefined || route.query.utm_source !== undefined) {
    const { open: _open, auth: _auth, utm_source, utm_campaign, ...rest } = route.query
    router.replace({ path: route.path, query: rest })
    if (utm_source === 'email') track('email_click', { campaign: String(utm_campaign || 'unknown') })
  }
  if (action) action()
}

onMounted(async () => {
  track('app_open', { tab: activeList.value })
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
    await fetchScansToday()
    trackDayReturns()
  }
})

// Day-1 / day-7 retention events, counted from account creation, once each.
function trackDayReturns() {
  const user = currentUser.value
  if (!user?.created_at) return
  const days = Math.floor((Date.now() - new Date(user.created_at).getTime()) / 86400000)
  const event = days === 1 ? 'day1_return' : days >= 7 && days < 14 ? 'day7_return' : null
  const key = `dj_${event}_${user.id}`
  if (!event || storage.get(key)) return
  storage.set(key, '1')
  track(event)
}

// Handle login that happens after the component is already mounted
// (onMounted ran while user was on the login screen, so getSession() returned null)
watch(scanOpen, (open) => { if (!open) fetchScansToday() })

watch(currentUser, async (newUser, oldUser) => {
  if (newUser && !oldUser) {
    trackDayReturns()
    const returnTo = route.query.returnTo
    if (typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//') && !returnTo.startsWith('/app')) {
      await router.replace(returnTo)
      return
    }
    if (sessionChecked.value) applyDeepLink()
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
  // Never steal focus into the toolbar from inside an open dialog.
  if (document.querySelector('[role="dialog"][aria-modal="true"], .modal-backdrop')) return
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

function onOpenWhiskyEvent(e) {
  const w = whiskies.value.find(x => String(x.id) === String(e.detail?.id))
  if (w) openViewModal(w)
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

function armTasteReveal(w) {
  pendingTasteReveal.value = (w.list || activeList.value) === 'journal'
    && storage.get('dj_taste_reveal_seen') !== '1'
    && isMilestone(tasteEvidence(whiskies.value))
  if (!pendingTasteReveal.value) return
  if (!sharePromptWhisky.value && !shareModalWhisky.value) maybeShowTasteReveal()
}

function maybeShowTasteReveal() {
  if (!pendingTasteReveal.value || tasteRevealOpen.value) return
  if (sharePromptWhisky.value || shareModalWhisky.value || modalOpen.value) return
  pendingTasteReveal.value = false
  storage.set('dj_taste_reveal_seen', '1')
  tasteRevealOpen.value = true
}

function closeSharePrompt() {
  sharePromptWhisky.value = null
  maybeShowTasteReveal()
}

function closeShareModal() {
  shareModalWhisky.value = null
  maybeShowTasteReveal()
}

function openTwinsFromReveal() {
  tasteRevealOpen.value = false
  subsOpen.value = true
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
  // Both journal and wishlist deletes are reversible (trash + Undo), so the
  // mental model is consistent: the trash can always be undone, and a
  // wishlist bottle returns to the wishlist (not the journal) on restore.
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

// A catalogue result the user already owns: journal → log another dram,
// wishlist → open the entry (from where it can be moved to the journal).
function onLogExisting(w) {
  if ((w.list || 'journal') === 'journal') openLogModal(w)
  else openViewModal(w)
}

function onScanSaved(w) {
  toast(t.value.whiskyAdded(w.name))
  if ((w.list || activeList.value) === 'journal' && storage.get('dj_no_share_prompt') !== '1') {
    // Same lifetime cap as the catalogue path — scan saves must not nag forever.
    const shown = parseInt(storage.get('dj_share_prompts_shown') || '0', 10) || 0
    if (shown < 3) {
      storage.set('dj_share_prompts_shown', String(shown + 1))
      sharePromptWhisky.value = w
    }
  }
  armTasteReveal(w)
}

function onSaved(w) {
  const isFirst = !editingWhisky.value && journal.value.length === 1
  track('whisky_saved', { isFirst, list: w.list || activeList.value, editing: !!editingWhisky.value })
  if (isFirst) track('first_whisky_saved', { list: w.list || activeList.value })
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
  armTasteReveal(w)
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
.auth-screen--checking { align-items: center; justify-content: center; }
.auth-checking-label { color: var(--peat-light); font-size: 0.8rem; letter-spacing: 0.12em; text-transform: uppercase; }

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
  font-size:0.75rem;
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
@media (pointer: coarse) {
  .filter-select { min-height: 40px; padding: 8px 10px; }
  .btn-sort-dir { width: 40px; height: 40px; }
  .btn-clear-filters { min-height: 40px; }
  .taste-nudge-dismiss { min-width: 40px; min-height: 40px; }
}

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
.wishlist-grid.list-view { grid-template-columns: 1fr !important; }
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

/* Scan quota badge shown inside the FAB scan menu item */
.scan-quota-badge {
  font-size: 0.68rem;
  font-weight: 600;
  color: var(--peat-light);
  border: 0.5px solid var(--border-hi);
  border-radius: 999px;
  padding: 1px 7px;
  margin-left: 6px;
  white-space: nowrap;
}
.scan-quota-badge--full {
  color: var(--danger);
  border-color: var(--danger);
}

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
.taste-nudge {
  display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
  padding: 14px 16px; margin-bottom: 16px; border-radius: 14px;
  border: 0.5px solid var(--border-hi); background: rgba(200, 130, 42, 0.08);
}
.taste-nudge-icon {
  width: 36px; height: 36px; border-radius: 50%; flex: 0 0 auto;
  display: flex; align-items: center; justify-content: center;
  background: rgba(200, 130, 42, 0.16); color: var(--amber-light);
}
.taste-nudge-body { flex: 1; min-width: 180px; }
.taste-nudge-title { font-weight: 600; color: var(--text-primary); font-size: 0.92rem; margin-bottom: 2px; }
.taste-nudge-text { color: var(--text-secondary); font-size: 0.8rem; line-height: 1.5; }
.taste-nudge-actions { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.taste-nudge-cta {
  font: inherit; font-size: 0.78rem; font-weight: 600; cursor: pointer;
  padding: 8px 14px; border-radius: 999px; border: 0.5px solid var(--amber);
  background: var(--amber); color: var(--on-amber); white-space: nowrap;
}
.taste-nudge-cta:hover { opacity: 0.88; }
.taste-nudge-dismiss {
  background: none; border: none; cursor: pointer; color: var(--peat-light);
  padding: 6px; border-radius: 50%; display: inline-flex;
}
.taste-nudge-dismiss:hover { color: var(--text-primary); background: rgba(200, 130, 42, 0.1); }
@media (max-width: 560px) {
  .taste-nudge-actions { width: 100%; justify-content: space-between; }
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
  /* Single column: the user's own wishlist first; recommendations follow
     as a swipeable row so they never read as wishlist items. */
  .recs-col { position: static; min-width: 0; }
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
