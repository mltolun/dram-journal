<template>
  <!-- ── Gallery (default) card ── -->
  <div
    v-if="!compact"
    class="wcard"
    :class="{
      selected,
      trash: isTrash,
    }"
    :style="selectColor ? `border-color:${selectColor}` : ''"
    @click="isTrash ? null : $emit('view', whisky)"
   >
     <button v-if="!isWishlist && !isTrash" type="button" class="sel-toggle" :class="{ selected }" @click.stop="$emit('toggle')" :aria-label="`${t.compare}: ${whisky.name}`" :aria-pressed="selected" :title="t.compare"><span class="sel-ring" :style="selectColor ? `background:${selectColor};border-color:${selectColor}` : ''"><span v-if="selectColor" class="sel-check" aria-hidden="true">✓</span></span></button>

    <img class="wcard-photo" :src="cardImage" alt="" loading="lazy">

    <div class="wcard-body">
      <div class="wcard-meta-row">
        <span class="wcard-type" :class="`type-${whisky.type}`">{{ t.types[whisky.type] }}</span>
        <span v-if="!isTrash && whisky.rating" class="wcard-rating-pill">
          <StarIcon :size="10" aria-hidden="true" /> {{ whisky.rating }}
        </span>
        <span v-if="!isTrash" class="wcard-dram-pill">
          <GlassWaterIcon :size="10" /> {{ dramCount }}
        </span>
        <span v-if="isTrash" class="wcard-trash-pill">
          <Trash2Icon :size="10" /> {{ daysLeft }} {{ daysLeft === 1 ? t.trashDaySingular : t.trashDayPlural }}
        </span>
      </div>
      <div class="wcard-distillery">{{ whisky.distillery || '—' }}</div>
       <span v-if="isTrash" class="wcard-name-btn wcard-name-static">{{ whisky.name }}</span>
       <button v-else type="button" class="wcard-name-btn" @click.stop="$emit('view', whisky)" :aria-label="`${t.viewDram}: ${whisky.name}`">{{ whisky.name }}</button>
      <div class="wcard-age">{{ ageLabel }}{{ whisky.abv ? ' · ' + whisky.abv + ' abv' : '' }}</div>
      <!-- Flavour bars for journal and wishlist entries -->
      <div v-if="!isTrash" class="wcard-bars">
        <div v-for="a in ATTRS" :key="a" class="bar-row-s">
          <div class="bar-lbl-s">{{ t.attrs[a] }}</div>
          <div class="bar-track-s">
            <div class="bar-fill-s" :style="{ width: (whisky[a] || 0) * 20 + '%', ...(selectColor ? { background: selectColor, opacity: '0.75' } : {}) }"></div>
          </div>
          <div class="bar-val-s">{{ whisky[a] || 0 }}</div>
        </div>
      </div>
    </div>

    <div class="wcard-actions">
      <template v-if="isTrash">
        <button class="wcard-btn restore" @click.stop="$emit('restore')" :aria-label="`${t.trashRestore}: ${whisky.name}`" :data-tooltip="t.trashRestore"><RotateCcwIcon :size="14" aria-hidden="true" /> {{ t.trashRestore }}</button>
        <button class="wcard-btn del" @click.stop="$emit('delete')" :aria-label="`${t.deletePermanently}: ${whisky.name}`" :data-tooltip="t.deletePermanently"><Trash2Icon :size="14" aria-hidden="true" /></button>
      </template>
      <template v-else-if="isWishlist">
        <button class="wcard-btn wcard-btn--primary" @click.stop="$emit('move')" :aria-label="`${t.moveToJournal}: ${whisky.name}`"><ArrowUpIcon :size="14" aria-hidden="true" /> {{ t.moveToJournal }}</button>
        <button class="wcard-btn" @click.stop="$emit('share')" :aria-label="`${t.share}: ${whisky.name}`" :data-tooltip="t.share"><Share2Icon :size="14" aria-hidden="true" /></button>
        <button class="wcard-btn del" @click.stop="$emit('delete')" :aria-label="`${t.deletePermanently}: ${whisky.name}`" :data-tooltip="t.deletePermanently"><Trash2Icon :size="14" aria-hidden="true" /></button>
      </template>
      <template v-else>
        <button class="wcard-btn wcard-btn--primary" @click.stop="$emit('dram')" :aria-label="`${t.logAnotherDramShort}: ${whisky.name}`"><PlusIcon :size="14" aria-hidden="true" /> {{ t.cardLogDram }}</button>
        <button class="wcard-btn" @click.stop="$emit('share')" :aria-label="`${t.share}: ${whisky.name}`" :data-tooltip="t.share"><Share2Icon :size="14" aria-hidden="true" /></button>
        <button class="wcard-btn del" @click.stop="$emit('delete')" :aria-label="`${t.moveToTrashBtn}: ${whisky.name}`" :data-tooltip="t.moveToTrashBtn"><Trash2Icon :size="14" aria-hidden="true" /></button>
      </template>
    </div>
  </div>

  <!-- ── Compact list row ── -->
  <div
    v-else
    class="wcard-row"
    :class="{ selected, trash: isTrash, 'menu-open': moreOpen }"
    :style="selectColor ? `border-left-color:${selectColor}` : ''"
    @click="isTrash ? null : $emit('view', whisky)"
   >
     <span class="wcard-type wcard-row-type" :class="`type-${whisky.type}`">{{ t.types[whisky.type] }}</span>

    <div class="wcard-row-info">
      <span v-if="isTrash" class="wcard-row-name wcard-name-btn wcard-name-static">{{ whisky.name }}</span>
      <button v-else type="button" class="wcard-row-name wcard-name-btn" @click.stop="$emit('view', whisky)" :aria-label="`${t.viewDram}: ${whisky.name}`">{{ whisky.name }}</button>
      <span class="wcard-row-meta">{{ whisky.distillery || '—' }} · {{ ageLabel }}{{ whisky.abv ? ' · ' + whisky.abv : '' }}</span>
    </div>

    <span v-if="whisky.rating" class="wcard-row-rating"><StarIcon :size="10" /> {{ whisky.rating }}</span>
    <span v-if="!isTrash" class="wcard-row-dram"><GlassWaterIcon :size="10" /> {{ dramCount }}</span>
    <span v-if="isTrash" class="wcard-trash-pill wcard-row-trash"><Trash2Icon :size="10" /> {{ daysLeft }}d</span>

    <div class="wcard-row-actions" @click.stop>
      <template v-if="isTrash">
        <button class="wcard-btn wcard-row-primary" @click="$emit('restore')" :aria-label="`${t.trashRestore}: ${whisky.name}`"><RotateCcwIcon :size="11" aria-hidden="true" /></button>
        <button class="wcard-btn del" @click="$emit('delete')" :aria-label="`${t.deletePermanently}: ${whisky.name}`"><Trash2Icon :size="11" aria-hidden="true" /></button>
      </template>
      <template v-else-if="isWishlist">
        <button class="wcard-btn wcard-row-primary" @click="$emit('move')" :aria-label="`${t.moveToJournal}: ${whisky.name}`"><ArrowUpIcon :size="11" aria-hidden="true" /></button>
        <button class="wcard-btn" @click="$emit('share')" :aria-label="`${t.share}: ${whisky.name}`"><Share2Icon :size="11" /></button>
        <button class="wcard-btn del" @click="$emit('delete')" :aria-label="`${t.deletePermanently}: ${whisky.name}`"><Trash2Icon :size="11" /></button>
      </template>
      <template v-else>
        <button class="wcard-btn wcard-row-primary" @click="$emit('dram')" :aria-label="`${t.logAnotherDramShort}: ${whisky.name}`"><PlusIcon :size="11" /></button>
        <button class="wcard-btn" @click="$emit('share')" :aria-label="`${t.share}: ${whisky.name}`"><Share2Icon :size="11" /></button>
        <button type="button" class="sel-toggle sel-toggle--row" :class="{ selected }" @click="$emit('toggle')" :aria-label="`${t.compare}: ${whisky.name}`" :aria-pressed="selected" :title="t.compare"><span class="sel-ring" :style="selectColor ? `background:${selectColor};border-color:${selectColor}` : ''"><span v-if="selectColor" class="sel-check" aria-hidden="true">✓</span></span></button>
        <button class="wcard-btn del" @click="$emit('delete')" :aria-label="`${t.moveToTrashBtn}: ${whisky.name}`"><Trash2Icon :size="11" /></button>
      </template>

      <!-- Phones: secondary actions live behind an overflow menu so the row fits -->
      <div class="wcard-more" ref="moreWrap" @focusout="onMoreFocusOut">
        <button
          type="button"
          class="wcard-btn wcard-more-btn"
          ref="moreBtn"
          @click.stop="toggleMore"
          :aria-label="t.moreOptions"
          :title="t.moreOptions"
          :aria-expanded="moreOpen"
          aria-haspopup="menu"
        ><MoreHorizontalIcon :size="14" aria-hidden="true" /></button>
        <transition name="wcard-menu">
          <div v-if="moreOpen" class="wcard-more-menu" ref="moreMenuEl" role="menu" :aria-label="t.moreOptions" @keydown="onMoreKeydown">
            <template v-if="isTrash">
              <button type="button" class="wcard-more-item wcard-more-item--danger" role="menuitem" @click="runRowAction('delete')">
                <Trash2Icon :size="12" aria-hidden="true" /> {{ t.trashDeleteNow }}
              </button>
            </template>
            <template v-else-if="isWishlist">
              <button type="button" class="wcard-more-item" role="menuitem" @click="runRowAction('share')">
                <Share2Icon :size="12" aria-hidden="true" /> {{ t.share }}
              </button>
              <button type="button" class="wcard-more-item wcard-more-item--danger" role="menuitem" @click="runRowAction('delete')">
                <Trash2Icon :size="12" aria-hidden="true" /> {{ t.trashDeleteNow }}
              </button>
            </template>
            <template v-else>
              <button type="button" class="wcard-more-item" role="menuitem" @click="runRowAction('share')">
                <Share2Icon :size="12" aria-hidden="true" /> {{ t.share }}
              </button>
              <button type="button" class="wcard-more-item" role="menuitemcheckbox" :aria-checked="selected" @click="runRowAction('toggle')">
                <Columns2Icon :size="12" aria-hidden="true" /> {{ t.compare }}
                <CheckIcon v-if="selected" :size="12" class="wcard-more-check" aria-hidden="true" />
              </button>
              <button type="button" class="wcard-more-item wcard-more-item--danger" role="menuitem" @click="runRowAction('delete')">
                <Trash2Icon :size="12" aria-hidden="true" /> {{ t.moveToTrashBtn }}
              </button>
            </template>
          </div>
        </transition>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch, onBeforeUnmount } from 'vue'
import {
  ArrowUp as ArrowUpIcon,
  Check as CheckIcon,
  Columns2 as Columns2Icon,
  MoreHorizontal as MoreHorizontalIcon,
  Trash2 as Trash2Icon,
  Share2 as Share2Icon,
  RotateCcw as RotateCcwIcon,
  Star as StarIcon,
  Plus as PlusIcon,
  GlassWater as GlassWaterIcon,
} from 'lucide-vue-next'
import { ATTRS } from '../lib/constants.js'
import { useI18n } from '../composables/useI18n.js'
import { daysUntilFlush, dramLogs } from '../composables/useWhiskies.js'
import placeholderImg from '../assets/bottle-placeholder.jpg'

const props = defineProps({ whisky: Object, selected: Boolean, selectColor: String, compact: Boolean })
const emit = defineEmits(['toggle', 'view', 'delete', 'share', 'move', 'restore', 'dram'])

// Row overflow menu (phones): one button opens the secondary actions.
const moreOpen = ref(false)
const moreWrap = ref(null)
const moreBtn = ref(null)
const moreMenuEl = ref(null)
function closeMore(refocus = false) {
  moreOpen.value = false
  if (refocus) moreBtn.value?.focus()
}
async function toggleMore() {
  moreOpen.value = !moreOpen.value
  if (moreOpen.value) {
    await nextTick()
    moreMenuEl.value?.querySelector('.wcard-more-item')?.focus()
  }
}
function runRowAction(name) {
  moreOpen.value = false
  emit(name)
}
function onMoreKeydown(e) {
  const items = [...(moreMenuEl.value?.querySelectorAll('.wcard-more-item') || [])]
  const idx = items.indexOf(document.activeElement)
  if (e.key === 'Escape') {
    e.preventDefault()
    closeMore(true)
  } else if (e.key === 'ArrowDown') {
    e.preventDefault()
    items[(idx + 1) % items.length]?.focus()
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    items[(idx - 1 + items.length) % items.length]?.focus()
  }
}
function onDocClick(e) {
  if (moreWrap.value && !moreWrap.value.contains(e.target)) closeMore()
}
function onMoreFocusOut(e) {
  if (moreOpen.value && e.relatedTarget && !moreWrap.value?.contains(e.relatedTarget)) closeMore()
}
watch(moreOpen, (open) => {
  if (open) document.addEventListener('click', onDocClick, true)
  else document.removeEventListener('click', onDocClick, true)
})
onBeforeUnmount(() => document.removeEventListener('click', onDocClick, true))

const { t } = useI18n()
const isWishlist = computed(() => props.whisky?.list === 'wishlist')
const isTrash    = computed(() => props.whisky?.list === 'trash')
const cardImage  = computed(() => props.whisky?.photo_url || placeholderImg)
const daysLeft   = computed(() => daysUntilFlush(props.whisky))
// Age is free text ("12", "10 years", "12 Years Old · 46%"): only a bare number gets the "yo" suffix.
const ageLabel   = computed(() => {
  const age = String(props.whisky?.age ?? '').trim()
  if (!age) return 'NAS'
  return /^\d+$/.test(age) ? `${age} yo` : age
})
const dramCount   = computed(() => {
  if (!props.whisky?.id) return 0
  return dramLogs.value.filter(l => l.whisky_id === props.whisky.id).length
})
</script>

<style scoped>
.wcard-meta-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 2px;
}
.wcard-rating-pill {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  font-weight: 500;
  color: var(--amber-light);
  display: flex;
  align-items: center;
  gap: 3px;
  letter-spacing: 0.04em;
  line-height: 1;
}
.wcard-dram-pill {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  font-weight: 500;
  color: var(--amber-light);
  display: flex;
  align-items: center;
  gap: 3px;
  letter-spacing: 0.04em;
  line-height: 1;
}
.wcard-trash-pill {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  font-weight: 500;
  color: var(--peat-light);
  opacity: 0.7;
  letter-spacing: 0.04em;
}
.wcard-wish-notes {
  font-size: 0.75rem;
  color: var(--peat-light);
  font-style: italic;
  line-height: 1.5;
  overflow: hidden;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
/* Trash card: greyed-out */
.wcard.trash {
  cursor: default;
  border-style: dashed;
  border-color: rgba(200,130,42,0.3);
}
.wcard.trash .wcard-photo {
  opacity: 0.35;
  filter: grayscale(0.7);
}
.wcard.trash .wcard-body {
  opacity: 0.45;
  filter: grayscale(0.5);
}
.wcard.trash .wcard-actions {
  opacity: 1;
  filter: none;
}
.wcard.trash:hover {
  border-color: rgba(200,130,42,0.55);
}
.wcard.trash:hover .wcard-body {
  opacity: 0.6;
}
.wcard-btn.restore {
  flex: 2;
  display: flex;
  align-items: center;
  gap: 4px;
}
.wcard-btn.restore:hover {
  border-color: var(--success);
  color: var(--success-soft);
}

.wcard-name-btn {
  background: none; border: none; padding: 0 24px 0 0; margin: 0;
  font-family: 'Inter', sans-serif; font-size: 0.98rem; font-weight: 600;
  line-height: 1.3; letter-spacing: -0.01em; color: var(--text-primary);
  text-align: left; cursor: pointer; max-width: 100%;
}
.wcard-name-btn:hover { color: var(--amber-light); }
.wcard-name-static { cursor: default; }
.wcard-name-static:hover { color: var(--text-primary); }
@media (pointer: coarse) {
  .wcard-name-btn { min-height: 40px; display: flex; align-items: center; }
}
.wcard-name-btn:focus-visible { outline: 2px solid var(--amber-light); outline-offset: 2px; }
/* Compare toggle: the top-right circle is the only select control on the card.
   Hit area is 36–40px though the visible ring is 18px, so it stays tappable. */
.sel-toggle {
  position: absolute; top: 6px; right: 6px; z-index: 2;
  width: 36px; height: 36px; padding: 0; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: transparent; border: none; border-radius: 50%; cursor: pointer;
}
.sel-toggle--row { position: static; width: 34px; height: 34px; }
.sel-toggle:focus-visible { outline: 2px solid var(--amber-light); outline-offset: 2px; }
.sel-ring {
  width: 18px; height: 18px; border-radius: 50%;
  border: 1.5px solid rgba(200,130,42,0.45);
  background: transparent;
  display: flex; align-items: center; justify-content: center;
  transition: border-color 0.15s;
}
.sel-toggle:hover .sel-ring { border-color: var(--amber); }
.sel-ring .sel-check { font-size:10px; font-weight: 800; color: #fff; line-height: 1; }

/* Gallery actions: tall, calm, one labelled primary */
.wcard-actions .wcard-btn { min-height: 40px; border-radius: 10px; padding: 7px 0; }
.wcard-actions .wcard-btn svg { width: 15px; height: 15px; }
.wcard-btn--primary {
  flex: 1.6 !important; color: var(--amber-light) !important; font-weight: 600;
  border-color: rgba(200,130,42,0.35) !important; background: rgba(200,130,42,0.08);
  white-space: nowrap;
}
.wcard-btn--primary:hover { border-color: var(--amber) !important; color: var(--amber-light) !important; }
.wcard-photo {
  height: 148px; padding: 10px;
  background: radial-gradient(ellipse at center, rgba(200,130,42,0.10), var(--bg-input) 72%);
}
/* Larger touch targets on coarse pointers */
@media (pointer: coarse) {
  .wcard-btn { min-height: 40px; }
  .wcard-row-actions .wcard-btn { width: 40px; height: 40px; }
  .sel-toggle { width: 40px; height: 40px; }
}

/* ── Compact list row ── */
.wcard-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  background: var(--bg-card);
  border: 0.5px solid var(--border);
  border-left: 3px solid transparent;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, box-shadow 0.15s;
  box-shadow: var(--shadow-card);
  min-width: 0;
}
.wcard-row.menu-open { z-index: 20; }
.wcard-row:hover {
  background: rgba(200, 130, 42, 0.03);
  border-color: var(--border-hi);
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
}
.wcard-row.selected { border-left-color: var(--amber); background: rgba(200,130,42,0.04); }
.wcard-row.trash { opacity: 0.7; cursor: default; border-style: dashed; }
.wcard-row-type { flex-shrink: 0; }
.wcard-row-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.wcard-row-name {
  padding: 0;
  text-align: left;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: -0.01em;
}
.wcard-row-meta {
  font-size:0.75rem;
  color: var(--peat-light);
  font-family: 'JetBrains Mono', monospace;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wcard-row-rating {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  font-weight: 500;
  color: var(--amber-light);
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}
.wcard-row-dram {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  font-weight: 500;
  color: var(--amber-light);
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}
.wcard-row-trash { flex-shrink: 0; }
.wcard-row-actions {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}
.wcard-row-actions .wcard-btn {
  flex: none;
  width: 34px;
  height: 34px;
  padding: 0;
  border-radius: 9px;
}

/* ── Phone row overflow menu ── */
.wcard-more { display: none; position: relative; flex-shrink: 0; }
.wcard-more-menu {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  min-width: 176px;
  background: var(--bg-modal);
  border: 0.5px solid var(--border-hi);
  border-radius: 10px;
  box-shadow: var(--shadow-modal);
  overflow: hidden;
  z-index: 60;
  transform-origin: top right;
}
.wcard-more-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 40px;
  padding: 9px 13px;
  background: none;
  border: none;
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.12s, color 0.12s;
}
.wcard-more-item + .wcard-more-item { border-top: 0.5px solid var(--border); }
.wcard-more-item:hover,
.wcard-more-item:focus-visible { background: rgba(200,130,42,0.08); }
.wcard-more-item svg { flex-shrink: 0; color: var(--amber-light); }
.wcard-more-item--danger { color: var(--danger); }
.wcard-more-item--danger svg { color: var(--danger); }
.wcard-more-item--danger:hover,
.wcard-more-item--danger:focus-visible { background: var(--danger-soft); }
.wcard-more-check { margin-left: auto; }
.wcard-menu-enter-active, .wcard-menu-leave-active { transition: opacity 0.12s ease, transform 0.12s ease; }
.wcard-menu-enter-from, .wcard-menu-leave-to { opacity: 0; transform: translateY(-4px) scale(0.97); }

/* Phones: primary action + overflow only; hide type pill so the name fits. */
@media (max-width: 680px) {
  .wcard-row { gap: 8px; padding: 8px 10px; }
  .wcard-row-type { display: none; }
  .wcard-row-actions > .wcard-btn:not(.wcard-row-primary),
  .wcard-row-actions > .sel-toggle--row { display: none; }
  .wcard-more { display: block; }
}
</style>
