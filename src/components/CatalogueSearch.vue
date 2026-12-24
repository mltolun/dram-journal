<template>
  <div class="catalogue-search">

    <!-- Scan match banner — shown when opened from a scan result -->
    <div v-if="initialQuery && !userHasTyped" class="cs-scan-banner">
      <span class="cs-scan-icon"><CameraIcon :size="14" /></span>
      <span>{{ t.scanMatchHint || 'Showing matches for your scanned bottle' }}</span>
    </div>

    <!-- Search input -->
    <div class="cs-input-wrap">
      <span class="cs-icon"><SearchIcon :size="14" /></span>
      <input
        ref="inputEl"
        v-model="query"
        class="cs-input"
        data-autofocus
        :placeholder="t.catalogueSearchPlaceholder || 'Search whisky or distillery…'"
        :aria-label="t.catalogueSearchPlaceholder || 'Search whisky or distillery…'"
        autocomplete="off"
        @input="onInput"
      />
      <button v-if="query" class="cs-clear" type="button" :aria-label="t.clearSearch" @click="onClear"><XIcon :size="12" aria-hidden="true" /></button>
    </div>

    <!-- Min-length hint -->
    <div v-if="query.length === 1" class="cs-state cs-hint" role="status">
      {{ t.csMinChars }}
    </div>

    <!-- Results -->
    <div class="cs-results" v-if="query.length >= 2">
      <div class="sr-only" role="status" aria-live="polite">
        {{ searching ? (t.searching || 'Searching…') : (searchError ? t.catalogueSearchFailed : (results.length ? t.resultWhiskies(results.length) : (t.catalogueNoResults || ''))) }}
      </div>
      <div v-if="searching" class="cs-state" role="status">{{ t.searching || 'Searching…' }}</div>

      <div v-else-if="searchError" class="cs-state cs-error" role="alert">
        {{ t.catalogueSearchFailed }}
        <button class="cs-retry" type="button" @click="search(query)">{{ t.tryAgain }}</button>
      </div>

      <div v-else-if="results.length === 0" class="cs-state cs-empty" role="status">
        {{ t.catalogueNoResults || 'No results found.' }}
      </div>

      <button
        v-else
        v-for="item in results"
        :key="item.id"
        type="button"
        class="cs-item"
        :class="{ 'cs-item--owned': owned[item.id] }"
        @click="owned[item.id] ? $emit('existing', owned[item.id]) : $emit('pick', item)"
      >
        <div class="cs-thumb">
          <img v-if="item.photo_url" :src="item.photo_url" :alt="item.name" class="cs-img" loading="lazy" decoding="async">
          <div v-else class="cs-img-placeholder"><GlassWaterIcon :size="28" /></div>
        </div>
        <div class="cs-info">
          <div class="cs-name">{{ item.name }}</div>
          <div class="cs-meta">
            <span v-if="item.distillery">{{ item.distillery }}</span>
            <span v-if="item.distillery && (item.country || item.type)" class="cs-dot">·</span>
            <span v-if="item.country">{{ item.country }}</span>
            <span v-if="item.country && item.type" class="cs-dot">·</span>
            <span v-if="item.type" class="cs-badge" :class="`type-${item.type}`">{{ t.types?.[item.type] || item.type }}</span>
          </div>
          <div class="cs-sub" v-if="item.age || item.abv">
            <span v-if="item.age">{{ item.age }}</span>
            <span v-if="item.age && item.abv" class="cs-dot">·</span>
            <span v-if="item.abv">{{ item.abv }}</span>
          </div>
          <div v-if="owned[item.id]" class="cs-owned">
            {{ owned[item.id].list === 'wishlist' ? t.csInWishlist : t.csInJournal }}
          </div>
        </div>
        <span class="cs-arrow" aria-hidden="true">›</span>
      </button>
    </div>

    <!-- Manual entry fallback -->
    <div class="cs-manual">
      <span class="cs-manual-label">
        {{ initialQuery && !userHasTyped
          ? (t.scanNotThisOne || 'Not the right one?')
          : (t.catalogueNotFound || 'Not in the list?') }}
      </span>
      <button class="cs-manual-btn" @click="$emit('manual', query.trim())">
        {{ initialQuery && !userHasTyped
          ? (t.scanAddManually || 'Use scanned data')
          : (t.catalogueAddManually || 'Add manually') }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import {
  GlassWater as GlassWaterIcon,
  X as XIcon,
  Camera as CameraIcon,
  Search as SearchIcon
} from 'lucide-vue-next'
import { useCatalogue } from '../composables/useCatalogue.js'
import { useI18n } from '../composables/useI18n.js'
import { whiskies } from '../composables/useWhiskies.js'

const props = defineProps({
  initialQuery: { type: String, default: '' },
})
defineEmits(['pick', 'manual', 'existing'])

const { t } = useI18n()
const { results, searching, searchError, debouncedSearch, search, clear } = useCatalogue()

// Catalogue entries the user already has, so a repeat pour is offered as
// "log another dram" instead of failing as a duplicate after the form is filled.
const owned = computed(() => {
  const map = {}
  for (const w of whiskies.value) {
    if (w.catalogue_id && w.list !== 'trash') map[w.catalogue_id] = w
  }
  return map
})

const query        = ref('')
const inputEl      = ref(null)
const userHasTyped = ref(false)

onMounted(() => {
  if (props.initialQuery) {
    query.value = props.initialQuery
    search(props.initialQuery)   // immediate search, no debounce
  } else {
    inputEl.value?.focus()
  }
})

function onInput() {
  userHasTyped.value = true
  debouncedSearch(query.value)
}

function onClear() {
  query.value        = ''
  userHasTyped.value = true
  clear()
  inputEl.value?.focus()
}
</script>

<style scoped>
.cs-owned {
  margin-top: 3px;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--amber-light);
}
.catalogue-search {
  display: flex;
  flex-direction: column;
  gap: 0;
  padding: 16px 20px;
}

/* ── Scan banner ── */
.cs-scan-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(200, 130, 42, 0.08);
  border: 0.5px solid var(--border);
  border-radius: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
  font-size: 0.78rem;
  color: var(--amber-light);
}
.cs-scan-icon { font-size: 0.9rem; }

/* ── Input ── */
.cs-input-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 0 12px;
  margin-bottom: 12px;
  transition: border-color 0.18s, box-shadow 0.18s;
}
.cs-input-wrap:focus-within {
  border-color: var(--amber);
  box-shadow: 0 0 0 3px rgba(200,130,42,0.35);
}
.cs-icon { font-size: 0.85rem; opacity: 0.5; }
.cs-input {
  flex: 1;
  background: none;
  border: none;
  outline: none;
  color: var(--text-primary);
  font-size: 0.95rem;
  padding: 12px 0;
}
.cs-input::placeholder { color: var(--text-secondary); opacity: 0.5; }
.cs-clear {
  background: none;
  border: none;
  color: var(--text-secondary);
  cursor: pointer;
  font-size: 0.8rem;
  opacity: 0.8;
  padding: 10px;
  margin: -6px;
  display: flex;
  align-items: center;
}
.cs-clear:hover { opacity: 1; color: var(--text-primary); }

/* ── Results ── */
.cs-results {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 340px;
  overflow-y: auto;
  margin-bottom: 12px;
}
.cs-state {
  text-align: center;
  padding: 20px;
  color: var(--text-secondary);
  font-size: 0.85rem;
}
.cs-hint { padding: 12px; font-size: 0.78rem; }
.cs-error { color: var(--danger); display: flex; flex-direction: column; align-items: center; gap: 10px; }
.cs-retry {
  background: none;
  border: 0.5px solid var(--border-hi);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 0.78rem;
  padding: 6px 14px;
  cursor: pointer;
  font-family: 'Inter', sans-serif;
}
.cs-retry:hover { border-color: var(--amber); color: var(--amber-light); }

/* ── Item ── */
.cs-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 8px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s;
  background: none;
  border: none;
  width: 100%;
  text-align: left;
  font: inherit;
  color: inherit;
}
.cs-item:hover { background: var(--bg-card); }

.cs-thumb {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 6px;
  overflow: hidden;
  border: 0.5px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-input);
}
.cs-img { width: 100%; height: 100%; object-fit: contain; }
.cs-img-placeholder { font-size: 1.2rem; opacity: 0.4; }

.cs-info { flex: 1; min-width: 0; }
.cs-name {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cs-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  margin-top: 2px;
  font-size:0.75rem;
  color: var(--text-secondary);
}
.cs-dot { opacity: 0.6; }
.cs-sub {
  font-size:0.75rem;
  color: var(--text-secondary);
  margin-top: 2px;
}
.cs-badge {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 1px 6px;
  border-radius: 20px;
}
.cs-arrow {
  color: var(--text-secondary);
  opacity: 0.3;
  font-size: 1.2rem;
  flex-shrink: 0;
}

/* ── Manual fallback ── */
.cs-manual {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0 0;
  border-top: 0.5px solid var(--border);
  margin-top: 4px;
}
.cs-manual-label {
  font-size: 0.8rem;
  color: var(--text-secondary);
}
.cs-manual-btn {
  background: none;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--amber-light);
  font-size: 0.8rem;
  padding: 6px 14px;
  cursor: pointer;
  transition: all 0.15s;
}
.cs-manual-btn:hover {
  background: var(--bg-card);
  border-color: var(--border-hi);
}
@media (pointer: coarse) {
  .cs-clear { min-width: 40px; min-height: 40px; }
  .cs-manual-btn { min-height: 40px; }
}
</style>