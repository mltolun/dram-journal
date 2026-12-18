/**
 * eval-flavor-profiles.js — calibration check for the flavour extraction
 * pipeline against a small hand-scored gold set (scripts/gold/flavor-gold.json).
 *
 * Runs the real researchOne() in DRY_RUN mode (never writes) and reports
 * per-axis mean absolute error vs the gold scores, so prompt/model/threshold
 * changes can be compared objectively instead of by feel.
 *
 * Requires the same env as research-flavor-profiles.js:
 *   SUPABASE_URL, SUPABASE_SERVICE_KEY, GEMINI_KEY, TINYFISH_API_KEY
 * (Supabase is only used as the client constructor; all writes are dry-run.)
 */
import { readFileSync } from 'node:fs'
import { SCORE_KEYS } from './lib/flavor.js'

process.env.DRY_RUN = 'true'
const { researchOne } = await import('./research-flavor-profiles.js')

const gold = JSON.parse(readFileSync(new URL('./gold/flavor-gold.json', import.meta.url), 'utf8'))

const totals = Object.fromEntries(SCORE_KEYS.map((k) => [k, { err: 0, n: 0 }]))
let updated = 0, kept = 0, missing = 0

for (const g of gold) {
  const w = { id: `gold-${g.name}`, name: g.name, distillery: g.distillery, age: g.age,
    nose: null, palate: null, flavor_previous: null, flavor_method: null, flavor_model: null }
  try {
    const r = await researchOne(w, new Date().toISOString())
    if (r.outcome === 'updated') {
      updated++
      const parts = SCORE_KEYS.map((k) => {
        if (r.scores[k] == null) return `${k}:—`
        const e = Math.abs(r.scores[k] - g.scores[k])
        totals[k].err += e; totals[k].n++
        return `${k}:${r.scores[k]}(Δ${e})`
      })
      console.log(`✓ ${g.name}  ${parts.join('  ')}`)
    } else {
      kept++
      console.log(`· ${g.name}  kept (${r.why || r.outcome})`)
    }
  } catch (err) {
    missing++
    console.log(`✗ ${g.name}  ${err.message}`)
  }
}

console.log(`\nUpdated ${updated}/${gold.length} · kept ${kept} · errors ${missing}`)
for (const k of SCORE_KEYS) {
  const t = totals[k]
  console.log(`  ${k.padEnd(10)} MAE ${t.n ? (t.err / t.n).toFixed(2) : '—'}  (n=${t.n})`)
}
