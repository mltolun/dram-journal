/**
 * fix-catalogue-distilld.js — applies the audit fixes to the live catalogue.
 *
 * Sources of truth, in order: the audit JSONL (/tmp/dj-catalogue-audit.jsonl,
 * identity-verified Distilld comparisons) for facts; deterministic rules for
 * the rest. Every write is preceded by a full before-snapshot appended to
 * APPLY_LOG (JSONL), so any row can be restored from the log.
 *
 * DRY-RUN by default. Set APPLY=true to write.
 *
 * Fixes:
 *  A. Literal "null" strings -> NULL, then backfilled from Distilld.
 *  B. Type normalisation: unknown type values -> "other"; type contradicting
 *     country (scotch outside Scotland etc.) -> derived from country
 *     (Scotland→scotch, Ireland→irish, Japan→japanese, United States→bourbon,
 *     else other; United Kingdom→scotch only with a Scottish region).
 *  C. Distilld fact patches (compared rows only): country mismatch or
 *     UK-granularity -> Distilld country; region mismatch/missing -> fill;
 *     nonsense regions ("Single Malt"…) cleared when Distilld has none;
 *     distillery spelling -> Distilld; age mismatch/missing -> Distilld;
 *     ABV mismatch -> Distilld.
 *  D. Duplicates: exact name+distillery groups whose verified facts agree
 *     (same age+ABV) are merged into the most complete row: user whiskies
 *     are repointed, the duplicate catalogue row deleted (snapshot kept).
 *     Groups with differing ABV are left alone (likely distinct bottlings).
 *
 * Flavour-profile re-scoring is NOT done here — use
 * assess-catalogue-distilld.js for the flagged rows.
 *
 * Env: SUPABASE_URL/VITE_SUPABASE_URL, SUPABASE_SERVICE_KEY (via .env),
 *      APPLY=true, AUDIT_LOG=/tmp/dj-catalogue-audit.jsonl,
 *      APPLY_LOG=/tmp/dj-catalogue-fixes.jsonl
 */

import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { existsSync, readFileSync, appendFileSync } from 'node:fs'

const env = process.env
const APPLY = env.APPLY === 'true'
const AUDIT_LOG = env.AUDIT_LOG || '/tmp/dj-catalogue-audit.jsonl'
const APPLY_LOG = env.APPLY_LOG || '/tmp/dj-catalogue-fixes.jsonl'
const KNOWN_TYPES = ['scotch', 'irish', 'bourbon', 'japanese', 'other']
const SCOTTISH_REGIONS = ['speyside', 'highland', 'islay', 'lowland', 'lowlands', 'islands', 'campbeltown']
const NONSENSE_REGIONS = ['single malt', 'single malt scotch whisky', 'blend', 'blended malt', 'single cask']
const COLUMNS = 'id,name,distillery,country,region,type,age,abv,photo_url,nose,palate,dulzor,ahumado,cuerpo,frutado,especiado,flavor_method,flavor_sources,flavor_researched_at'

const isMissing = (v) => v == null || String(v).trim() === '' || String(v).trim().toLowerCase() === 'null'
const normText = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
const formatAbv = (n) => (Number.isInteger(n) ? `${n}%` : `${parseFloat(n.toFixed(2))}%`)

function typeFromCountry(country, region, currentType) {
  const c = normText(country)
  if (c === 'scotland') return 'scotch'
  if (c === 'ireland') return 'irish'
  if (c === 'japan') return 'japanese'
  if (c === 'united states' || c === 'usa') return 'bourbon'
  if (c === 'united kingdom') return SCOTTISH_REGIONS.includes(normText(region)) ? 'scotch' : 'other'
  return 'other'
}

async function main() {
  if (!env.VITE_SUPABASE_URL && !env.SUPABASE_URL) { console.error('[error] missing SUPABASE_URL'); process.exit(1) }
  const sb = createClient(env.SUPABASE_URL || env.VITE_SUPABASE_URL, env.SUPABASE_SERVICE_KEY)

  const audit = new Map()
  if (existsSync(AUDIT_LOG)) {
    for (const l of readFileSync(AUDIT_LOG, 'utf8').split('\n').filter(Boolean)) {
      try { const e = JSON.parse(l); if (e.outcome === 'compared') audit.set(e.id, e) } catch {}
    }
  }
  console.log(`[fix] ${audit.size} identity-verified Distilld comparisons available; APPLY=${APPLY}`)

  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('catalogue').select(COLUMNS).order('id').range(from, from + 999)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  const byId = new Map(rows.map((r) => [r.id, r]))
  const log = (entry) => appendFileSync(APPLY_LOG, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n')

  // ── Compute patches ───────────────────────────────────────────────────────
  const patches = new Map() // id -> {patch, reasons[]}
  const sameValue = (a, b) => {
    if (a == null || b == null) return a == null && b == null
    if (typeof a === 'string' && typeof b === 'string') return normText(a) === normText(b)
    return String(a) === String(b)
  }
  const addPatch = (id, patch, reason) => {
    // Skip no-ops: re-running against a stale audit log would otherwise
    // re-propose (and rewrite) values already applied.
    const cur = byId.get(id)
    const effective = Object.fromEntries(Object.entries(patch).filter(([k, v]) => !sameValue(cur?.[k], v)))
    if (!Object.keys(effective).length) return
    if (!patches.has(id)) patches.set(id, { patch: {}, reasons: [] })
    Object.assign(patches.get(id).patch, effective)
    patches.get(id).reasons.push(reason)
  }

  for (const w of rows) {
    const a = audit.get(w.id)
    const d = a?.detail || {}

    // A. literal "null" strings
    for (const k of ['country', 'region', 'distillery', 'type', 'name']) {
      if (String(w[k] ?? '').trim().toLowerCase() === 'null') addPatch(w.id, { [k]: null }, `literal "null" ${k}->NULL`)
    }

    // C. Distilld facts
    let effCountry = isMissing(w.country) ? null : w.country
    let effRegion = isMissing(w.region) ? null : w.region
    if (a) {
      if (d.country?.verdict === 'mismatch' || d.country?.verdict === 'granularity') {
        // Granularity: only move UK -> constituent (catalogue convention is mostly Scotland etc.);
        // constituent -> UK is left as-is (both correct).
        if (d.country.verdict === 'mismatch' || normText(w.country) === 'united kingdom') {
          if (d.country.distilld && normText(d.country.distilld) !== normText(w.country)) {
            addPatch(w.id, { country: d.country.distilld }, `country ${w.country}->${d.country.distilld} (${d.country.verdict})`)
            effCountry = d.country.distilld
          }
        }
      } else if (isMissing(w.country) && d.country?.distilld) {
        addPatch(w.id, { country: d.country.distilld }, `country backfill ${d.country.distilld}`)
        effCountry = d.country.distilld
      }
      if (d.region?.verdict === 'mismatch' || d.region?.verdict === 'missing-in-catalogue') {
        if (d.region.distilld) { addPatch(w.id, { region: d.region.distilld }, `region ${w.region}->${d.region.distilld}`); effRegion = d.region.distilld }
      } else if (d.region?.verdict === 'missing-on-distilld' && NONSENSE_REGIONS.includes(normText(w.region))) {
        addPatch(w.id, { region: null }, `nonsense region "${w.region}"->NULL`); effRegion = null
      }
      if (d.distillery?.verdict === 'mismatch' && d.distillery.distilld) {
        addPatch(w.id, { distillery: d.distillery.distilld }, `distillery ${w.distillery}->${d.distillery.distilld}`)
      } else if (isMissing(w.distillery) && d.distillery?.distilld) {
        addPatch(w.id, { distillery: d.distillery.distilld }, `distillery backfill ${d.distillery.distilld}`)
      }
      if (d.age?.verdict === 'mismatch' && d.age.distilld != null) addPatch(w.id, { age: d.age.distilld }, `age ${w.age}->${d.age.distilld}`)
      else if (d.age?.verdict === 'missing-in-catalogue' && d.age.distilld != null) addPatch(w.id, { age: d.age.distilld }, `age backfill ${d.age.distilld}`)
      if (d.abv && d.abv.catalogue != null && d.abv.distilld != null && Math.abs(d.abv.catalogue - d.abv.distilld) > 0.05) {
        addPatch(w.id, { abv: formatAbv(d.abv.distilld) }, `abv ${w.abv}->${formatAbv(d.abv.distilld)}`)
      }
    } else if (NONSENSE_REGIONS.includes(normText(w.region))) {
      // Not yet compared, but a style ("Single Malt") is never a region.
      addPatch(w.id, { region: null }, `nonsense region "${w.region}"->NULL`); effRegion = null
    }

    // B. type normalisation (uses effective country/region after patches)
    const curType = patches.get(w.id)?.patch.type !== undefined ? patches.get(w.id).patch.type : (isMissing(w.type) ? null : String(w.type))
    if (curType != null && !KNOWN_TYPES.includes(curType)) {
      addPatch(w.id, { type: 'other' }, `unknown type "${curType}"->other`)
    } else if (effCountry && curType) {
      const expected = typeFromCountry(effCountry, effRegion ?? w.region, curType)
      const specific = ['scotch', 'irish', 'japanese', 'bourbon']
      if (specific.includes(curType) && curType !== expected) {
        addPatch(w.id, { type: expected }, `type ${curType}->${expected} (country=${effCountry})`)
      }
    }
  }

  // ── D. Duplicates ─────────────────────────────────────────────────────────
  const groups = new Map()
  for (const w of rows) {
    const k = `${normText(w.name)}|${normText(w.distillery)}`
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(w)
  }
  const merges = [] // {keepId, dropId, key}
  const keptDupNotes = []
  const completeness = (r) => [r.country, r.region, r.age, r.photo_url, r.nose, r.palate].filter((v) => !isMissing(v)).length + (r.flavor_method === 'web-research' ? 2 : 0)
  for (const [k, v] of groups.entries()) {
    if (v.length < 2) continue
    const abvs = new Set(v.map((r) => normText(r.abv)))
    const ages = new Set(v.map((r) => String(r.age ?? '')))
    if (abvs.size > 1 || ages.size > 1) { keptDupNotes.push({ key: k, reason: `differing abv/age (${[...abvs].join('/')}, ages ${[...ages].join('/')}) — kept separate` }); continue }
    const sorted = [...v].sort((x, y) => completeness(y) - completeness(x))
    for (const dup of sorted.slice(1)) merges.push({ keepId: sorted[0].id, dropId: dup.id, key: k })
  }
  const dropIds = new Set(merges.map((m) => m.dropId))

  // Patches for rows being dropped are pointless — drop them.
  for (const id of dropIds) patches.delete(id)

  const tally = {}
  for (const { patch, reasons } of patches.values()) for (const r of reasons) { const head = r.split(' ')[0]; tally[head] = (tally[head] || 0) + 1 }
  console.log(`[fix] patches for ${patches.size} rows:`, JSON.stringify(tally))
  console.log(`[fix] merges: ${merges.length} duplicate rows dropped; kept-separate groups: ${keptDupNotes.length}`)
  for (const n of keptDupNotes) console.log(`[fix]   kept: ${n.key} — ${n.reason}`)

  if (!APPLY) {
    // Show a sample + write the would-be log to a dry file for inspection.
    let shown = 0
    for (const [id, { patch, reasons }] of patches) {
      if (shown++ < 15) console.log(`  ${byId.get(id).name}: ${JSON.stringify(patch)} (${reasons.join('; ')})`)
    }
    console.log('[fix] DRY-RUN — nothing written. Re-run with APPLY=true.')
    return
  }

  // ── Apply patches (snapshot first) ────────────────────────────────────────
  let applied = 0
  for (const [id, { patch, reasons }] of patches) {
    log({ action: 'patch', id, before: byId.get(id), patch, reasons })
    const { error } = await sb.from('catalogue').update(patch).eq('id', id)
    if (error) { console.error(`[fix] FAILED ${id}: ${error.message}`); continue }
    applied++
  }
  console.log(`[fix] applied ${applied}/${patches.size} patches`)

  // ── Apply merges: repoint user whiskies, then delete duplicate catalogue row
  let merged = 0
  for (const m of merges) {
    const dup = byId.get(m.dropId); const keep = byId.get(m.keepId)
    log({ action: 'merge-drop', id: m.dropId, before: dup, keepId: m.keepId, key: m.key })
    const { data: refs, error: refErr } = await sb.from('whiskies').select('id').eq('catalogue_id', m.dropId)
    if (refErr) { console.error(`[fix] refs lookup failed ${m.dropId}: ${refErr.message}`); continue }
    if (refs?.length) {
      const { error } = await sb.from('whiskies').update({ catalogue_id: m.keepId }).eq('catalogue_id', m.dropId)
      if (error) { console.error(`[fix] repoint failed ${m.dropId}: ${error.message}`); continue }
      console.log(`[fix] repointed ${refs.length} user whisky(ies) ${m.dropId.slice(0, 8)} -> ${m.keepId.slice(0, 8)} (${dup.name})`)
    }
    const { error } = await sb.from('catalogue').delete().eq('id', m.dropId)
    if (error) { console.error(`[fix] delete failed ${m.dropId}: ${error.message}`); continue }
    merged++
  }
  console.log(`[fix] merged ${merged} duplicates. Snapshot log: ${APPLY_LOG}`)
}

main().catch((err) => { console.error('[fix] fatal:', err); process.exit(1) })
