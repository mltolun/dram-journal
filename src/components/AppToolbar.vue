<template>
  <div class="toolbar-wrap" v-if="showToolbar">
    <div class="toolbar">

      <!-- Search bar -->
      <div class="toolbar-search">
        <SearchIcon :size="14" class="toolbar-search-icon" aria-hidden="true" />
        <input
          class="toolbar-search-input"
          type="search"
          :placeholder="t.searchPlaceholder"
          v-model="searchQuery"
          :aria-label="t.searchPlaceholder"
          aria-keyshortcuts="/"
          autocomplete="off"
          spellcheck="false"
        />
        <button v-if="searchQuery" type="button" class="toolbar-search-clear" @click="searchQuery = ''" :aria-label="t.clearSearchFilters"><XIcon :size="13" aria-hidden="true" /></button>
        <kbd v-else class="toolbar-search-kbd" aria-hidden="true">/</kbd>
      </div>

      <!-- Right: selected badge + Compare + Filters -->
      <div class="toolbar-right">
        <button
          v-if="selectedCount > 0"
          class="compare-badge compare-badge--clear"
          @click.prevent.stop="onClearSelected"
          :title="t.clearSelected"
          :aria-label="`${selectedCount} ${t.selected} — ${t.clearSelected}`"
          type="button"
        >{{ selectedCount }} {{ t.selected }} <XIcon :size="11" aria-hidden="true" /></button>

        <button
          v-if="activeList === 'journal'"
          class="btn-t btn-compare"
          :class="{ ready: selectedCount >= 2, active: compareOpen }"
          :disabled="selectedCount < 2"
          @click="$emit('compare')"
          :aria-label="t.compare"
          :title="selectedCount < 2 ? t.compareNeedsTwo : undefined"
        ><Columns2Icon :size="14" aria-hidden="true" /> <span class="btn-label">{{ t.compare }}</span></button>

        <button
          v-if="activeList === 'journal'"
          class="btn-t btn-outline btn-filter"
          :class="{ active: filtersOpen }"
          @click="$emit('filter')"
          :aria-label="t.filters"
          :aria-expanded="filtersOpen"
        ><SlidersHorizontalIcon :size="14" aria-hidden="true" /> <span class="btn-label">{{ t.filters }}</span><span v-if="filterCount > 0" class="filter-count">{{ filterCount }}</span></button>

        <!-- Add Entry dropdown (desktop only, not in Feed — nothing to add there) -->
        <div v-if="activeList !== 'feed' && activeList !== 'stats'" class="add-entry-wrap" ref="addWrap" @focusout="onAddFocusOut">
          <button
            class="btn-t btn-primary btn-add-desktop"
            ref="addBtn"
            @click.stop="toggleAddMenu"
            :aria-expanded="addOpen"
            aria-haspopup="menu"
            :aria-label="t.addEntry"
          ><PlusIcon :size="14" aria-hidden="true" /> <span class="btn-label">{{ t.addEntry }}</span></button>
          <transition name="add-menu">
            <div v-if="addOpen" class="add-menu" ref="addMenuEl" role="menu" :aria-label="t.addEntry" @keydown="onAddMenuKeydown">
              <button class="add-menu-item" @click.stop="choose('add')" role="menuitem">
                <SearchIcon :size="14" aria-hidden="true" />
                <span class="add-menu-label">{{ t.searchCatalogue }}<span v-if="lastPath === 'catalogue'" class="last-used-tag">{{ t.lastUsed }}</span></span>
              </button>
              <button class="add-menu-item" @click.stop="choose('scan')" role="menuitem">
                <CameraIcon :size="14" aria-hidden="true" />
                <span class="add-menu-label">{{ t.scanBottle }}<span v-if="lastPath === 'scan'" class="last-used-tag">{{ t.lastUsed }}</span></span>
              </button>
            </div>
          </transition>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { searchQuery } from '../composables/useSearch.js'
import { storage } from '../lib/storage.js'
import { track } from '../lib/analytics.js'
import {
  X as XIcon,
  Columns2 as Columns2Icon,
  SlidersHorizontal as SlidersHorizontalIcon,
  Search as SearchIcon,
  Plus as PlusIcon,
  Camera as CameraIcon,
} from 'lucide-vue-next'

const { t } = useI18n()

const props = defineProps({
  selectedCount:   Number,
  compareOpen:     Boolean,
  activeList:      String,
  onClearSelected: Function,
  filtersOpen:     Boolean,
  filterCount:     { type: Number, default: 0 },
})

const emit = defineEmits(['compare', 'filter', 'add', 'scan'])

// Search (and Add, outside Feed) is available in every tab — the Wishlist
// and Feed both filter by searchQuery, so hiding the toolbar there made
// that filtering unreachable and left desktop Wishlist with no way to add.
const showToolbar = computed(() => props.activeList !== 'stats')

const addOpen = ref(false)
const addWrap = ref(null)
const addBtn = ref(null)
const addMenuEl = ref(null)

const lastPath = ref(storage.get('dj_add_path') || '')
function choose(action) {
  addOpen.value = false
  lastPath.value = action === 'add' ? 'catalogue' : 'scan'
  storage.set('dj_add_path', lastPath.value)
  track('add_path', { path: lastPath.value, surface: 'toolbar' })
  if (action === 'add') emit('add')
  else emit('scan')
}

async function toggleAddMenu() {
  addOpen.value = !addOpen.value
  if (addOpen.value) {
    await nextTick()
    addMenuEl.value?.querySelector('.add-menu-item')?.focus()
  }
}

function onAddMenuKeydown(e) {
  const items = [...(addMenuEl.value?.querySelectorAll('.add-menu-item') || [])]
  const idx = items.indexOf(document.activeElement)
  if (e.key === 'Escape') {
    e.preventDefault()
    addOpen.value = false
    addBtn.value?.focus()
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    items[(idx + 1) % items.length]?.focus()
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    items[(idx - 1 + items.length) % items.length]?.focus()
  }
}

function onClickOutside(e) {
  if (addWrap.value && !addWrap.value.contains(e.target)) addOpen.value = false
}

function onAddFocusOut(e) {
  if (addOpen.value && addWrap.value && e.relatedTarget && !addWrap.value.contains(e.relatedTarget)) addOpen.value = false
}

onMounted(() => document.addEventListener('click', onClickOutside))
onBeforeUnmount(() => document.removeEventListener('click', onClickOutside))
</script>

<style scoped>
.last-used-tag { margin-left: 8px; font-size: 0.72rem; color: var(--amber-light); border: 0.5px solid var(--border-hi); border-radius: 999px; padding: 1px 7px; }
.btn-filter.active { background: rgba(200,130,42,0.12); color: var(--amber); border-color: rgba(200,130,42,0.4); }
.filter-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: var(--amber);
  color: var(--peat);
  font-size:0.75rem;
  font-weight: 700;
  margin-left: 2px;
}

/* ── Toolbar layout: search fills, buttons on the right ── */
.toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 24px;
  border-bottom: 0.5px solid var(--border);
}

.toolbar-search {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
}
.toolbar-search-icon {
  position: absolute;
  left: 10px;
  color: var(--peat-light);
  pointer-events: none;
  flex-shrink: 0;
}
.toolbar-search-input {
  width: 100%;
  background: var(--bg-input);
  border: 0.5px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  padding: 7px 34px 7px 32px;
  outline: none;
  transition: border-color 0.18s, box-shadow 0.18s;
  min-width: 0;
}
.toolbar-search-input:focus {
  border-color: var(--amber);
  box-shadow: 0 0 0 3px rgba(200, 130, 42, 0.35);
}
.toolbar-search-clear {
  position: absolute;
  right: 4px;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  border-radius: 6px;
  color: var(--peat-light);
  cursor: pointer;
}
.toolbar-search-clear:hover { color: var(--text-primary); }
@media (pointer: coarse) { .toolbar-search-clear { width: 40px; height: 40px; } }
.toolbar-search-kbd {
  position: absolute;
  right: 10px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  color: var(--peat-light);
  border: 0.5px solid var(--border-hi);
  border-radius: 4px;
  padding: 1px 6px;
  pointer-events: none;
}
@media (max-width: 768px) { .toolbar-search-kbd { display: none; } }
.toolbar-search-input::placeholder { color: var(--peat-light); opacity: 0.8; }
.toolbar-search-input::-webkit-search-cancel-button { display: none; }

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

/* Desktop Add Entry dropdown */
.add-entry-wrap {
  position: relative;
}
.add-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  background: var(--bg-modal);
  border: 0.5px solid var(--border-hi);
  border-radius: 10px;
  box-shadow: var(--shadow-modal);
  overflow: hidden;
  min-width: 190px;
  z-index: 400;
}
.add-menu-item {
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
.add-menu-label {
  flex: 1 1 auto;
  min-width: 0;
  line-height: 1.3;
  white-space: normal;
}
.add-menu-item:hover { background: rgba(200,130,42,0.08); color: var(--text-primary); }
.add-menu-item svg {
  margin-top: 1px;
  flex-shrink: 0;
}
.add-menu-item + .add-menu-item { border-top: 0.5px solid var(--border); }

.add-menu-enter-active { transition: opacity 0.15s, transform 0.15s; }
.add-menu-leave-active { transition: opacity 0.1s, transform 0.1s; }
.add-menu-enter-from,
.add-menu-leave-to { opacity: 0; transform: scale(0.92) translateY(-6px); }

/* Desktop Add Entry button — hidden on mobile (FAB used instead) */
@media (max-width: 768px) {
  .add-entry-wrap { display: none; }
}

/* ── Mobile: icon-only buttons ── */
@media (max-width: 768px) {
  .toolbar { padding: 8px 16px; }
  .btn-label { display: none; }
  .btn-t { padding: 7px 9px; min-height: 40px; min-width: 40px; justify-content: center; }
  .compare-badge { min-height: 40px; }
}
</style>
