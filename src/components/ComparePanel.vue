<template>
  <Teleport to="body">
    <div class="cp-backdrop" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.comparison" @click.self="$emit('close')">
      <div class="cp-overlay">

        <div class="cp-header">
          <span class="cp-title">{{ t.comparison }}</span>
          <button class="cp-close" :aria-label="t.closeComparison" @click="$emit('close')"><XIcon :size="14" aria-hidden="true" /></button>
        </div>

        <div v-if="!whiskies || whiskies.length === 0" class="cp-empty" role="status">{{ t.compareEmpty }}</div>
        <div v-else class="cp-scroll" tabindex="0" role="region" :aria-label="t.comparison">
          <div class="cp-table" role="table" :aria-label="t.comparison" :style="{ gridTemplateColumns: `repeat(${whiskies.length}, minmax(180px, 1fr))` }">

            <!-- ── Name / origin / badge ── -->
            <div class="cp-row" role="row" style="display: contents">
              <div v-for="(w, i) in whiskies" :key="`name-${w.id}`" class="cp-cell cp-cell--top" role="columnheader" :aria-label="`${i + 1} of ${whiskies.length}: ${w.name}`">
                <div class="cp-name"><span class="cp-index" aria-hidden="true" :style="{ background: COLOR_HEX[i] }">{{ i + 1 }}</span> <span :style="{ color: COLOR_HEX[i] }">{{ w.name }}</span></div>
                <div class="cp-origin">{{ w.origin || '—' }}</div>
                <span class="cm-badge" :style="TYPE_BADGE_STYLE[w.type] || TYPE_BADGE_STYLE.other">
                  {{ t.types[w.type] }}
                </span>
              </div>
            </div>

            <!-- ── Distillery ── -->
            <div class="cp-row" role="row" style="display: contents">
              <div v-for="w in whiskies" :key="`dist-${w.id}`" class="cp-cell" role="cell">
                <div class="cp-inline-lbl">{{ t.distillery }}</div>
                <div class="cp-val">{{ w.distillery || '—' }}</div>
              </div>
            </div>

            <!-- ── Age ── -->
            <div class="cp-row" role="row" style="display: contents">
              <div v-for="w in whiskies" :key="`age-${w.id}`" class="cp-cell" role="cell">
                <div class="cp-inline-lbl">{{ t.ageMaturation }}</div>
                <div class="cp-val">{{ w.age || '—' }}</div>
              </div>
            </div>

            <!-- ── Price ── -->
            <div class="cp-row" role="row" style="display: contents">
              <div v-for="w in whiskies" :key="`price-${w.id}`" class="cp-cell" role="cell">
                <div class="cp-inline-lbl">{{ t.price }}</div>
                <div class="cp-val">{{ w.price || '—' }}</div>
              </div>
            </div>

            <!-- ── Nose ── -->
            <div class="cp-row" role="row" style="display: contents">
              <div v-for="w in whiskies" :key="`nose-${w.id}`" class="cp-cell" role="cell">
                <div class="cp-inline-lbl">{{ t.nose }}</div>
                <div class="cp-val cp-val--italic">{{ w.nose || '—' }}</div>
              </div>
            </div>

            <!-- ── Palate ── -->
            <div class="cp-row" role="row" style="display: contents">
              <div v-for="w in whiskies" :key="`palate-${w.id}`" class="cp-cell" role="cell">
                <div class="cp-inline-lbl">{{ t.palate }}</div>
                <div class="cp-val cp-val--italic">{{ w.palate || '—' }}</div>
              </div>
            </div>

            <!-- ── Flavour profile header ── -->
            <div class="cp-row" role="row" style="display: contents">
              <div v-for="(w, i) in whiskies" :key="`flavour-header-${w.id}`" class="cp-cell cp-cell--section" role="cell">
                <span class="cp-section-lbl">{{ t.flavourProfileSection }}</span>
              </div>
            </div>

            <!-- ── Flavour bars ── -->
            <template v-for="a in ATTRS" :key="a">
              <div class="cp-row" role="row" style="display: contents">
                <div v-for="(w, i) in whiskies" :key="`${a}-${w.id}`" class="cp-cell cp-cell--attr" role="cell">
                  <div class="cp-inline-lbl">{{ t.attrs[a] }}</div>
                  <div class="cp-bar-row">
                    <div class="cp-bar-track">
                      <div class="cp-bar-fill" :style="{ width: (w[a] || 0) * 20 + '%', background: COLOR_HEX[i] }"></div>
                    </div>
                    <div class="cp-bar-val">{{ w[a] || 0 }}</div>
                  </div>
                </div>
              </div>
            </template>

            <!-- ── Rating ── -->
            <div class="cp-row" role="row" style="display: contents">
              <div v-for="w in whiskies" :key="`rating-${w.id}`" class="cp-cell" role="cell">
                <div class="cp-inline-lbl">{{ t.rating }}</div>
                <div v-if="w.rating" class="cp-stars" role="img" :aria-label="t.ratingXof5(w.rating)">
                  <span v-for="n in 5" :key="n" class="cp-star" :class="{ filled: n <= w.rating }" aria-hidden="true"><StarIcon :size="10" /></span>
                </div>
                <div v-else class="cp-val">—</div>
              </div>
            </div>

            <!-- ── Notes ── -->
            <div class="cp-row" role="row" style="display: contents">
              <div v-for="w in whiskies" :key="`notes-${w.id}`" class="cp-cell" role="cell">
                <div class="cp-inline-lbl">{{ t.personalNotesSection }}</div>
                <div class="cp-val cp-val--italic">{{ w.notes || t.noNotes }}</div>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref } from 'vue'
import { ATTRS, TYPE_BADGE_STYLE, COLOR_HEX } from '../lib/constants.js'
import { X as XIcon, Star as StarIcon } from 'lucide-vue-next'
import { useI18n } from '../composables/useI18n.js'
import { useDialog } from '../composables/useDialog.js'

defineProps({ whiskies: Array })
const emit = defineEmits(['close'])

const { t } = useI18n()
const rootEl = ref(null)
useDialog(rootEl, { onClose: () => emit('close') })
</script>

<style scoped>
.cp-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  animation: cp-fade-in 0.2s ease;
}
@keyframes cp-fade-in {
  from { opacity: 0; }
  to   { opacity: 1; }
}
.cp-overlay {
  width: 100%;
  max-width: 1100px;
  max-height: 85vh;
  background: var(--bg-modal);
  border: 0.5px solid var(--border-hi);
  border-bottom: none;
  border-radius: 16px 16px 0 0;
  display: flex;
  flex-direction: column;
  animation: cp-slide-up 0.25s cubic-bezier(.23,1,.32,1);
}
@keyframes cp-slide-up {
  from { transform: translateY(40px); opacity: 0; }
  to   { transform: translateY(0);    opacity: 1; }
}
.cp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.2rem 1.8rem 1rem;
  border-bottom: 0.5px solid var(--border);
  flex-shrink: 0;
}
.cp-title {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--amber);
}
.cp-close {
  background: none;
  border: 0.5px solid var(--border);
  border-radius: 5px;
  color: var(--peat-light);
  font-size:0.75rem;
  width: 36px;
  height: 36px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;
  flex-shrink: 0;
}
.cp-close:hover {
  border-color: var(--amber);
  color: var(--amber-light);
}
@media (pointer: coarse) {
  .cp-close { width: 40px; height: 40px; }
}
.cp-scroll:focus-visible { outline: 2px solid var(--amber-light); outline-offset: -2px; }
.cp-scroll {
  overflow-y: auto;
  overflow-x: auto;
  flex: 1;
  padding: 1.4rem 1.8rem 2rem;
}
.cp-empty {
  padding: 2.5rem 1.5rem;
  text-align: center;
  color: var(--text-secondary);
  font-size: 0.85rem;
}
.cp-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  color: var(--on-amber);
  font-size:0.75rem;
  font-weight: 700;
  margin-right: 6px;
  vertical-align: 1px;
}

/* ── Grid: N equal columns, no label column ── */
.cp-table {
  display: grid;
  border: 0.5px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}

.cp-cell {
  padding: 12px 14px;
  border-bottom: 0.5px solid var(--border);
  border-right: 0.5px solid var(--border);
  background: var(--bg-card);
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
}
.cp-cell:last-child { border-right: none; }

.cp-cell--top {
  padding: 14px 14px 12px;
}
.cp-cell--section {
  background: rgba(200,130,42,0.06);
  padding: 8px 14px;
  justify-content: center;
}
.cp-cell--attr {
  padding: 8px 14px;
}

/* Inline label shown above each value */
.cp-inline-lbl {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--peat-light);
  margin-bottom: 2px;
}
.cp-section-lbl {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--amber);
}

.cp-name {
  font-family: 'Inter', sans-serif; font-weight: 600; letter-spacing: -0.01em;
  font-size: 0.95rem;
  font-weight: 700;
  line-height: 1.25;
}
.cp-origin {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  margin-bottom: 4px;
}
.cp-val {
  font-size: 0.82rem;
  color: var(--cream-dark);
  line-height: 1.45;
}
.cp-val--italic {
  font-style: italic;
  color: var(--peat-light);
}
.cp-stars {
  display: flex;
  gap: 2px;
}
.cp-star {
  font-size: 0.9rem;
  color: var(--border-hi);
}
.cp-star.filled {
  color: var(--amber-light);
}
.cm-badge {
  display: inline-block;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  padding: 3px 9px;
  border-radius: 20px;
  line-height: 1.4;
}

/* Flavour bars */
.cp-bar-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.cp-bar-track {
  flex: 1;
  height: 4px;
  background: var(--bg-bar-track);
  border-radius: 2px;
  overflow: hidden;
}
.cp-bar-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 0.6s cubic-bezier(.23, 1, .32, 1);
}
.cp-bar-val {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  width: 14px;
  text-align: right;
  flex-shrink: 0;
}

/* Mobile: reduce padding */
@media (max-width: 480px) {
  .cp-scroll { padding: 0.8rem 0.6rem 1.5rem; }
  .cp-cell { padding: 10px 10px; }
  .cp-cell--top { padding: 10px 10px; }
  .cp-cell--attr { padding: 6px 10px; }
  .cp-name { font-size: 0.82rem; }
  .cp-header { padding: 1rem 1rem 0.8rem; }
}
</style>
