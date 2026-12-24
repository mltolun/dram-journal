<template>
  <main class="sample">
    <div class="sample-head">
      <RouterLink to="/" class="sample-back">{{ t.backToJournalBtn }}</RouterLink>
      <span class="sample-badge">{{ t.sampleBadge }}</span>
      <h1>{{ t.sampleTitle }}</h1>
      <p class="sample-sub">{{ t.sampleSub }}</p>
    </div>

    <div class="sample-grid">
      <article v-for="w in samples" :key="w.name" class="sample-card">
        <div class="sample-meta">
          <span class="wcard-type" :class="`type-${w.type}`">{{ t.types[w.type] }}</span>
          <span v-if="w.rating" class="sample-rating" role="img" :aria-label="t.ratingXof5(w.rating)">★ {{ w.rating }}</span>
        </div>
        <div class="sample-dist">{{ w.distillery }}</div>
        <h2 class="sample-name">{{ w.name }}</h2>
        <div class="sample-age">{{ w.age }} · {{ w.abv }}</div>
        <div v-if="w.notes" class="sample-notes">“{{ w.notes }}”</div>
        <div class="sample-bars">
          <div v-for="a in ATTRS" :key="a" class="sample-bar-row">
            <span class="sample-bar-lbl">{{ t.attrs[a] }}</span>
            <span class="sample-bar-track"><span class="sample-bar-fill" :style="{ width: w[a] * 20 + '%' }"></span></span>
            <span class="sample-bar-val">{{ w[a] }}</span>
          </div>
        </div>
      </article>
    </div>

    <div class="sample-cta">
      <RouterLink class="btn-t btn-primary sample-cta-btn" :to="{ path: '/app', query: { auth: 'register' } }">{{ t.landing.cta.btn }}</RouterLink>
    </div>
  </main>
</template>

<script setup>
import { ATTRS } from '../lib/constants.js'
import { useI18n } from '../composables/useI18n.js'
import { useNoindex } from '../composables/useNoindex.js'
import { track } from '../lib/analytics.js'

useNoindex()
track('sample_viewed')
const { t } = useI18n()

const samples = [
  { name: 'Kilkerran 12', distillery: 'Glengyle · Campbeltown', type: 'scotch', age: '12 yo', abv: '46%', rating: 4, notes: 'Citrus zest, vanilla, heather honey.', dulzor: 3, ahumado: 2, cuerpo: 4, frutado: 2, especiado: 3 },
  { name: 'Ardbeg Uigeadail', distillery: 'Ardbeg · Islay', type: 'scotch', age: 'NAS', abv: '54.2%', rating: 5, notes: 'Sherry, dried fruit, toffee, subtle peat smoke.', dulzor: 2, ahumado: 5, cuerpo: 4, frutado: 3, especiado: 3 },
  { name: 'Redbreast 12', distillery: 'Midleton · Ireland', type: 'irish', age: '12 yo', abv: '40%', rating: 4, notes: 'Pot still spice, honeycomb, toasted oak.', dulzor: 4, ahumado: 1, cuerpo: 3, frutado: 4, especiado: 2 },
]
</script>

<style scoped>
.sample { max-width: 1000px; margin: 0 auto; padding: 28px 20px 72px; color: var(--text-primary); }
.sample-head { text-align: center; margin-bottom: 36px; }
.sample-back { color: var(--amber-light); text-decoration: none; font-size: 0.85rem; display: inline-block; }
.sample-badge { display: inline-block; margin-left: 10px; font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--amber-light); border: 0.5px solid var(--border-hi); border-radius: 999px; padding: 2px 10px; vertical-align: middle; }
.sample h1 { font-size: 2rem; letter-spacing: -0.03em; margin: 18px 0 10px; }
.sample-sub { color: var(--text-secondary); max-width: 520px; margin: 0 auto; line-height: 1.65; }
.sample-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 18px; }
.sample-card { background: var(--bg-card); border: 0.5px solid var(--border); border-radius: var(--radius-lg, 16px); padding: 18px; box-shadow: var(--shadow-card); }
.sample-meta { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.sample-rating { font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; color: var(--amber-light); }
.sample-dist { font-size: 0.78rem; color: var(--text-secondary); }
.sample-name { font-size: 1.1rem; letter-spacing: -0.01em; margin: 2px 0 4px; }
.sample-age { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--text-secondary); margin-bottom: 12px; }
.sample-notes { font-style: italic; color: var(--text-secondary); font-size: 0.88rem; line-height: 1.55; margin-bottom: 14px; }
.sample-bars { display: flex; flex-direction: column; gap: 6px; }
.sample-bar-row { display: flex; align-items: center; gap: 8px; }
.sample-bar-lbl { font-size: 0.75rem; color: var(--text-secondary); width: 72px; text-align: right; flex-shrink: 0; }
.sample-bar-track { flex: 1; height: 4px; border-radius: 2px; background: var(--bg-bar-track); overflow: hidden; }
.sample-bar-fill { display: block; height: 100%; background: var(--amber); border-radius: 2px; }
.sample-bar-val { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--text-secondary); width: 14px; text-align: right; }
.sample-cta { text-align: center; margin-top: 44px; }
.sample-cta-btn { text-decoration: none; padding: 12px 28px; font-size: 0.9rem; }
@media (pointer: coarse) {
  .sample-back { display: inline-flex; align-items: center; min-height: 40px; padding: 0 4px; }
}
</style>
