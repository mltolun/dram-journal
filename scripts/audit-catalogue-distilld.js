/**
 * audit-catalogue-distilld.js — READ-ONLY catalogue audit against Distilld.
 *
 * Two passes:
 *  1. Internal integrity (no network): missing/literal-"null" values, ABV/age/
 *     type sanity, country↔type consistency, duplicate detection (exact
 *     name+distillery, name-only, same Distilld photo id).
 *  2. Distilld comparison (the original scraping source): each whisky is
 *     located on Distilld (exact page reconstructed from the photo_url
 *     _<id>.webp filename, falling back to Distilld search), identity-verified
 *     (title overlap + expressionMatches()), then facts are compared:
 *     country, region, distillery, age, ABV. Scotland/Wales/England vs
 *     "United Kingdom" is reported as a granularity difference, not an error.
 *     Flavour profiles are flagged heuristically (no LLM): Distilld flavour
 *     tags (Peaty/Spicy/Fruity/…), its Fresh↔Warm / Mild↔Full / Smooth↔Spicy
 *     character bars, and strong keywords in the description are compared
 *     against the catalogue's 5 scores — only clear contradictions flag.
 *
 * Nothing is written to Supabase. Results: a JSONL detail log (resumable —
 * processed ids are skipped on re-run), a CSV of flagged rows, and a Markdown
 * summary report.
 *
 * Required env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_KEY
 * Optional env:
 *   LIMIT        rows to fetch-compare this run (default: all remaining)
 *   CONCURRENCY  parallel Distilld fetches (default 6)
 *   LOG_FILE     JSONL detail log (default /tmp/dj-catalogue-audit.jsonl)
 *   REPORT_FILE  Markdown summary (default docs/catalogue-audit-distilld.md)
 *   CSV_FILE     flagged-rows CSV (default /tmp/dj-catalogue-audit.csv)
 *   SKIP_FETCH   "true" = internal checks + report only, no Distilld fetches
 */

import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseDistilldPage, directDistilldUrl, slugify, matchCandidate } from './assess-catalogue-distilld.js'
import { expressionMatches } from './lib/flavor.js'

const env = process.env
const SUPABASE_URL = env.SUPABASE_URL || env.VITE_SUPABASE_URL
const SUPABASE_SERVICE_KEY = env.SUPABASE_SERVICE_KEY
const LIMIT = env.LIMIT ? parseInt(env.LIMIT, 10) : Infinity
const CONCURRENCY = Math.max(1, parseInt(env.CONCURRENCY || '3', 10))
const LOG_FILE = env.LOG_FILE || '/tmp/dj-catalogue-audit.jsonl'
const REPORT_FILE = env.REPORT_FILE || 'docs/catalogue-audit-distilld.md'
const CSV_FILE = env.CSV_FILE || '/tmp/dj-catalogue-audit.csv'
const SKIP_FETCH = env.SKIP_FETCH === 'true'
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const COLUMNS = 'id,name,distillery,country,region,type,age,abv,photo_url,nose,palate,' +
  'dulzor,ahumado,cuerpo,frutado,especiado,flavor_method'
const SCORE_KEYS = ['dulzor', 'ahumado', 'cuerpo', 'frutado', 'especiado']
const KNOWN_TYPES = ['scotch', 'irish', 'bourbon', 'japanese', 'other']
const EXPECTED_COUNTRY = { scotch: 'scotland', irish: 'ireland', japanese: 'japan', bourbon: 'united states' }

// ── Normalisation helpers ─────────────────────────────────────────────────────

const stripAccents = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
export const normText = (s) => stripAccents(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
const isMissing = (v) => v == null || String(v).trim() === '' || String(v).trim().toLowerCase() === 'null'

function normCountry(s) {
  const c = normText(s)
  if (['usa', 'u s a', 'america', 'united states of america'].includes(c)) return 'united states'
  if (['uk', 'u k', 'great britain', 'britain'].includes(c)) return 'united kingdom'
  return c
}
// Scotland/Wales/England are UK countries; Distilld and the catalogue may
// disagree on granularity without either being wrong.
function countryVerdict(cat, src) {
  if (isMissing(cat) || isMissing(src)) return 'missing'
  const a = normCountry(cat), b = normCountry(src)
  if (a === b) return 'ok'
  const ukConstituents = ['scotland', 'wales', 'england', 'northern ireland']
  if ((ukConstituents.includes(a) && b === 'united kingdom') || (ukConstituents.includes(b) && a === 'united kingdom')) return 'granularity'
  return 'mismatch'
}

export function parseAbv(v) {
  if (isMissing(v)) return null
  const n = parseFloat(String(v).replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}

// ── Distilld fetching (better tags/bars parsing than the assess script) ──────

async function fetchText(url) {
  // Distilld rate-limits bursts with 503s: back off exponentially instead of
  // burning the row as an error.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) })
    if (res.ok) return res.text()
    if ((res.status === 429 || res.status === 503) && attempt < 4) {
      await sleep(5000 * 2 ** attempt)
      continue
    }
    throw new Error(`HTTP ${res.status} fetching ${url}`)
  }
}

function parseTagsBars(html) {
  const clean = html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ')
  // Only the hero block carries THIS whisky's tags (usually 2). Further down
  // the page, dialogs/related sections list the full tag vocabulary — using
  // those would flag every whisky as Peaty+Spicy+Fruity+…
  const heroStart = clean.indexOf('whisky-hero__flavours')
  const heroEnd = heroStart >= 0 ? clean.indexOf('whisky-hero__rating', heroStart) : -1
  const hero = heroStart >= 0 && heroEnd > heroStart ? clean.slice(heroStart, heroEnd) : ''
  const tags = [...new Set([...hero.matchAll(/flavour-tag[^>]*>(?:<i[^>]*><\/i>)?\s*([A-Za-z]+)/g)]
    .map((m) => m[1]).filter((t) => ['Malty', 'Fresh', 'Woody', 'Spicy', 'Fruity', 'Peaty'].includes(t)))]
  const bars = {}
  for (const m of clean.matchAll(/flavour-bar[\s\S]*?<span[^>]*>(\w+)<\/span>[\s\S]*?--progress:(\d+)%[\s\S]*?<span[^>]*>(\w+)<\/span>/g)) {
    const key = `${m[1]}-${m[3]}`
    if (!(key in bars)) bars[key] = parseInt(m[2], 10) // % toward FIRST pole; first occurrence is the whisky-character section
  }
  return { tags, bars }
}

const STOP = new Set(['the', 'of', 'and'])
function titleMatches(w, title) {
  const want = new Set(slugify(w.name).split('-').filter((t) => t && !STOP.has(t)))
  const got = new Set(slugify(title).split('-').filter((t) => t && !STOP.has(t)))
  if (!want.size || !got.size) return false
  const inter = [...want].filter((t) => got.has(t)).length
  return inter / Math.min(want.size, got.size) >= 0.8
}

async function findViaSearch(w) {
  const queries = []
  if (w.distillery && !w.name.toLowerCase().includes(w.distillery.toLowerCase())) queries.push(`${w.distillery} ${w.name}`)
  queries.push(w.name)
  let best = null
  for (const q of queries) {
    await sleep(300)
    const html = await fetchText(`https://distilld.io/search?q=${encodeURIComponent(q)}`)
    const urls = [...new Set([...html.matchAll(/href="(\/whisky\/[^"#]+)"/g)].map((m) => `https://distilld.io${m[1]}`))]
    const m = matchCandidate(w, urls)
    if (m && (!best || m.score > best.score)) best = m
    if (best?.score >= 1) break
  }
  return best?.url || null
}

async function loadDistilldPage(w) {
  const direct = directDistilldUrl(w)
  if (direct) {
    try {
      const html = await fetchText(direct)
      const p = parseDistilldPage(html, direct)
      if (titleMatches(w, p.title) && expressionMatches(w, p)) return { page: p, html, via: 'direct' }
    } catch { /* fall through to search */ }
  }
  const url = await findViaSearch(w)
  if (!url) return { page: null, via: 'search', reason: 'no-page' }
  const html = await fetchText(url)
  const p = parseDistilldPage(html, url)
  if (!titleMatches(w, p.title)) return { page: null, via: 'search', reason: 'title-mismatch', url, title: p.title }
  if (!expressionMatches(w, p)) return { page: null, via: 'search', reason: 'expression-mismatch', url, title: p.title }
  return { page: p, html, via: 'search' }
}

// ── Comparison ────────────────────────────────────────────────────────────────

const KEYWORDS = {
  ahumado: ['peat', 'smoke', 'smoky', 'iodine', 'medicinal'],
  dulzor: ['honey', 'sweet', 'caramel', 'toffee', 'sherry-sweet'],
  frutado: ['fruit', 'fruity', 'apple', 'pear', 'plum', 'raisin', 'cherry', 'citrus', 'apricot', 'berry', 'fig', 'orange'],
  especiado: ['spice', 'spicy', 'pepper', 'ginger', 'cinnamon', 'nutmeg'],
  cuerpo: ['full-bodied', 'full bodied', 'rich', 'oily', 'heavy', 'powerful', 'intense'],
}
const NEGATIONS = { ahumado: ['unpeated', 'no smoke', 'no peat', 'without peat'], cuerpo: ['light and delicate', 'light-bodied', 'light bodied', 'delicate and light'] }

function profileFlags(w, page, tags, bars) {
  const flags = []
  const desc = ` ${normText(page.description)} `
  const has = (axis) => KEYWORDS[axis].some((k) => desc.includes(k))
  const negated = (axis) => (NEGATIONS[axis] || []).some((k) => desc.includes(k))
  const tag = (t) => tags.includes(t)

  if (tag('Peaty') && w.ahumado <= 1) flags.push(`Peaty tag but ahumado=${w.ahumado}`)
  if (!tag('Peaty') && has('ahumado') && w.ahumado <= 1) flags.push(`smoke/peat in description but ahumado=${w.ahumado}`)
  if (negated('ahumado') && w.ahumado >= 3) flags.push(`unpeated/no-smoke but ahumado=${w.ahumado}`)
  if (tag('Fruity') && w.frutado <= 1) flags.push(`Fruity tag but frutado=${w.frutado}`)
  if (tag('Spicy') && w.especiado <= 1) flags.push(`Spicy tag but especiado=${w.especiado}`)
  if (has('especiado') && !tag('Spicy') && w.especiado <= 1 && (desc.includes('pepper') || desc.includes('ginger'))) flags.push(`pepper/ginger in description but especiado=${w.especiado}`)
  if (has('dulzor') && w.dulzor <= 1) flags.push(`honey/sweet/caramel in description but dulzor=${w.dulzor}`)
  // Character bars: value = position toward first pole.
  const mildFull = bars['Mild-Full'] // high = Mild pole = lighter body
  if (mildFull != null && mildFull >= 70 && w.cuerpo >= 4) flags.push(`Mild bar ${mildFull}% (light pole) but cuerpo=${w.cuerpo}`)
  if (mildFull != null && mildFull <= 30 && w.cuerpo <= 2) flags.push(`Full bar ${100 - mildFull}% but cuerpo=${w.cuerpo}`)
  const smoothSpicy = bars['Smooth-Spicy']
  if (smoothSpicy != null && smoothSpicy <= 30 && w.especiado <= 1) flags.push(`Spicy bar ${100 - smoothSpicy}% but especiado=${w.especiado}`)
  if (smoothSpicy != null && smoothSpicy >= 70 && w.especiado >= 4) flags.push(`Smooth bar ${smoothSpicy}% but especiado=${w.especiado}`)
  if (negated('cuerpo') && w.cuerpo >= 4) flags.push(`described light/delicate but cuerpo=${w.cuerpo}`)
  return flags
}

function compareRow(w, page, tags, bars) {
  const f = page.facts
  const issues = []
  const detail = {}

  const cv = countryVerdict(w.country, f.country)
  detail.country = { catalogue: w.country ?? null, distilld: f.country || null, verdict: cv }
  if (cv === 'mismatch') issues.push(`country: catalogue=${w.country} distilld=${f.country}`)

  const normRegion = (s) => normText(s).split(' ').map((t) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t)).join(' ')
  if (!isMissing(w.region) && !isMissing(f.region) && normRegion(w.region) !== normRegion(f.region)) {
    issues.push(`region: catalogue=${w.region} distilld=${f.region}`)
    detail.region = { catalogue: w.region, distilld: f.region, verdict: 'mismatch' }
  } else detail.region = { catalogue: w.region ?? null, distilld: f.region || null, verdict: isMissing(w.region) ? 'missing-in-catalogue' : (isMissing(f.region) ? 'missing-on-distilld' : 'ok') }

  if (!isMissing(w.distillery) && !isMissing(f.distillery) && normText(w.distillery) !== normText(f.distillery)) {
    issues.push(`distillery: catalogue=${w.distillery} distilld=${f.distillery}`)
    detail.distillery = { catalogue: w.distillery, distilld: f.distillery, verdict: 'mismatch' }
  } else detail.distillery = { catalogue: w.distillery ?? null, distilld: f.distillery || null, verdict: 'ok' }

  const catAbv = parseAbv(w.abv), srcAbv = parseAbv(f.abv)
  detail.abv = { catalogue: catAbv, distilld: srcAbv }
  if (catAbv != null && srcAbv != null && Math.abs(catAbv - srcAbv) > 0.05) issues.push(`abv: catalogue=${catAbv}% distilld=${srcAbv}%`)
  else if (catAbv == null && srcAbv != null) detail.abv.verdict = 'missing-in-catalogue'
  else if (srcAbv == null) detail.abv.verdict = 'missing-on-distilld'

  const srcAge = /^\d+$/.test(String(f.age || '').trim()) ? parseInt(f.age, 10) : null
  detail.age = { catalogue: w.age ?? null, distilld: srcAge }
  if (w.age != null && srcAge != null && Number(w.age) !== srcAge) issues.push(`age: catalogue=${w.age} distilld=${srcAge}`)
  else if (w.age == null && srcAge != null) detail.age.verdict = 'missing-in-catalogue'

  const flags = profileFlags(w, page, tags, bars)
  return { issues, detail, flags, tags, bars, distilldType: f.type || null }
}

// ── Internal checks ─────────────────────────────────────────────────────────--

function internalChecks(rows) {
  const out = { total: rows.length, missing: {}, literalNull: {}, dups: { exact: [], byName: [], byPhotoId: [] }, countryType: [], badType: [], badAbv: [], abvFormat: [], scoreNulls: {}, countries: {}, types: {} }
  const bump = (obj, k) => { obj[k] = (obj[k] || 0) + 1 }
  for (const r of rows) {
    bump(out.countries, isMissing(r.country) ? '(missing)' : r.country)
    bump(out.types, isMissing(r.type) ? '(missing)' : r.type)
    for (const k of ['name', 'distillery', 'country', 'region', 'type', 'abv', 'photo_url', 'nose', 'palate']) {
      if (isMissing(r[k])) bump(out.missing, k)
      if (String(r[k] ?? '').trim().toLowerCase() === 'null') bump(out.literalNull, k)
    }
    if (r.age == null) bump(out.missing, 'age')
    for (const k of SCORE_KEYS) if (r[k] == null) bump(out.scoreNulls, k)
    const expected = EXPECTED_COUNTRY[String(r.type || '').toLowerCase()]
    if (expected && !isMissing(r.country) && normCountry(r.country) !== expected) {
      out.countryType.push({ id: r.id, name: r.name, type: r.type, country: r.country })
    }
    if (!isMissing(r.type) && !KNOWN_TYPES.includes(String(r.type))) out.badType.push({ id: r.id, name: r.name, type: r.type })
    const abv = parseAbv(r.abv)
    if (abv == null || abv < 35 || abv > 75) out.badAbv.push({ id: r.id, name: r.name, abv: r.abv })
    else if (!/^\d+(\.\d)?%$/.test(String(r.abv).trim())) out.abvFormat.push({ id: r.id, name: r.name, abv: r.abv })
  }
  const groupBy = (keyFn) => {
    const m = new Map()
    for (const r of rows) { const k = keyFn(r); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(r) }
    return [...m.entries()].filter(([, v]) => v.length > 1).map(([k, v]) => ({ key: k, rows: v.map((x) => ({ id: x.id, name: x.name, distillery: x.distillery, age: x.age, abv: x.abv, country: x.country, photoId: String(x.photo_url || '').match(/_(\d+)\.webp/)?.[1] || null })) }))
  }
  out.dups.exact = groupBy((r) => `${normText(r.name)}|${normText(r.distillery)}`)
  out.dups.byName = groupBy((r) => normText(r.name))
  out.dups.byPhotoId = groupBy((r) => String(r.photo_url || '').match(/_(\d+)\.webp/)?.[1] || null)
  return out
}

// ── Main ──────────────────────────────────────────────────────────────────────

function doneIds() {
  // Errors are retried on the next run, not treated as done.
  if (!existsSync(LOG_FILE)) return new Set()
  return new Set(readFileSync(LOG_FILE, 'utf8').split('\n').filter(Boolean)
    .map((l) => { try { return JSON.parse(l) } catch { return null } })
    .filter((e) => e && e.outcome !== 'error').map((e) => e.id))
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) { console.error('[error] Missing SUPABASE_URL/VITE_SUPABASE_URL or SUPABASE_SERVICE_KEY'); process.exit(1) }
  const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('catalogue').select(COLUMNS).order('id').range(from, from + 999)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  console.log(`[audit] ${rows.length} catalogue rows loaded`)

  const internal = internalChecks(rows)
  console.log(`[audit] internal: ${internal.dups.exact.length} exact dup groups, ${internal.countryType.length} country↔type conflicts, ${internal.badType.length} bad types, ${internal.badAbv.length} bad ABVs`)

  const prior = SKIP_FETCH ? [] : (existsSync(LOG_FILE) ? readFileSync(LOG_FILE, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter((e) => e && e.outcome !== 'error') : [])
  const done = new Set(prior.map((e) => e.id))
  let results = [...prior]

  if (!SKIP_FETCH) {
    const queue = rows.filter((r) => !done.has(r.id)).slice(0, LIMIT)
    console.log(`[audit] comparing ${queue.length} rows against Distilld (resumed ${done.size}, concurrency ${CONCURRENCY})…`)
    let idx = 0, finished = 0
    async function worker() {
      while (idx < queue.length) {
        const w = queue[idx++]
        let entry
        try {
          const { page, html, via, reason, url, title } = await loadDistilldPage(w)
          if (!page) entry = { id: w.id, name: w.name, outcome: reason || 'no-page', via, url: url || null, title: title || null, issues: [], flags: [] }
          else {
            const { tags, bars } = parseTagsBars(html)
            const c = compareRow(w, page, tags, bars)
            entry = { id: w.id, name: w.name, distillery: w.distillery, flavor_method: w.flavor_method, outcome: 'compared', via, url: page.url, ...c }
          }
        } catch (err) {
          entry = { id: w.id, name: w.name, outcome: 'error', error: err.message, issues: [], flags: [] }
        }
        appendFileSync(LOG_FILE, JSON.stringify(entry) + '\n')
        results.push(entry)
        if (++finished % 100 === 0) console.log(`[audit] ${finished}/${queue.length}`)
        await sleep(120)
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  }

  writeReports(rows, internal, results)
  console.log(`[audit] report: ${REPORT_FILE}\n[audit] detail log: ${LOG_FILE}\n[audit] flagged CSV: ${CSV_FILE}`)
}

function writeReports(rows, internal, results) {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const compared = results.filter((r) => r.outcome === 'compared')
  const tally = (fn) => results.reduce((m, r) => { const k = fn(r); if (k) m[k] = (m[k] || 0) + 1; return m }, {})
  const issueKind = (r, prefix) => (r.issues || []).some((i) => i.startsWith(prefix))
  const factMismatches = compared.filter((r) => (r.issues || []).length)
  const profileFlagged = compared.filter((r) => (r.flags || []).length)
  const missingAge = compared.filter((r) => r.detail?.age?.verdict === 'missing-in-catalogue')
  const missingRegion = compared.filter((r) => r.detail?.region?.verdict === 'missing-in-catalogue')
  const granularity = compared.filter((r) => r.detail?.country?.verdict === 'granularity')
  const outcomes = tally((r) => r.outcome)
  const llmOnlyFlagged = profileFlagged.filter((r) => r.flavor_method === 'llm-only').length

  const csv = ['id,name,distillery,flavor_method,url,issues,profile_flags']
  for (const r of [...factMismatches, ...profileFlagged.filter((x) => !factMismatches.includes(x))]) {
    const esc = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`
    csv.push([r.id, esc(r.name), esc(r.distillery), r.flavor_method || '', r.url || '', esc((r.issues || []).join(' | ')), esc((r.flags || []).join(' | '))].join(','))
  }
  writeFileSync(CSV_FILE, csv.join('\n') + '\n')

  const list = (arr, fn, cap = 40) => arr.length ? arr.slice(0, cap).map(fn).join('\n') + (arr.length > cap ? `\n… and ${arr.length - cap} more (see CSV/log)` : '') : '(none)'
  const md = `# Catalogue audit vs Distilld — ${new Date().toISOString().slice(0, 10)}

Read-only audit. Detail log: \`${LOG_FILE}\` · flagged rows CSV: \`${CSV_FILE}\`

## Catalogue size & provenance
- Rows: **${internal.total}**
- flavor_method: ${Object.entries(tally2(rows, 'flavor_method')).map(([k, v]) => `${k}=${v}`).join(', ') || 'n/a'}
- \`llm-only\` rows have unsourced LLM-guessed profiles — treat their scores as unverified.

## Internal integrity
- Missing values: ${Object.entries(internal.missing).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}
- Literal \`"null"\` strings: ${Object.entries(internal.literalNull).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}
- Score nulls: ${Object.entries(internal.scoreNulls).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}
- Type values outside [scotch, irish, bourbon, japanese, other]: **${internal.badType.length}**
${list(internal.badType, (r) => `- ${r.name} — type=${JSON.stringify(r.type)} (${r.id})`)}
- ABV unparsable or outside 35–75%: **${internal.badAbv.length}**; odd format (no % / 2 decimals): **${internal.abvFormat.length}**
${list(internal.badAbv, (r) => `- ${r.name} — abv=${JSON.stringify(r.abv)}`)}
- Country↔type conflicts (scotch≠Scotland, irish≠Ireland, japanese≠Japan, bourbon≠United States): **${internal.countryType.length}**
${list(internal.countryType, (r) => `- ${r.name} — type=${r.type} country=${r.country}`)}
- Countries: ${Object.entries(internal.countries).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join(', ')}

### Duplicates
- Exact name+distillery groups: **${internal.dups.exact.length}** · name-only groups: **${internal.dups.byName.length}** · same Distilld photo-id groups: **${internal.dups.byPhotoId.length}**
${list(internal.dups.exact, (g) => `- ${g.key}: ${g.rows.map((x) => `${x.name} [age=${x.age} abv=${x.abv} photo=${x.photoId ?? '—'} id=${x.id.slice(0, 8)}…]`).join('  vs  ')}`)}

## Distilld comparison (${compared.length} of ${internal.total} rows compared)
- Outcomes: ${Object.entries(outcomes).map(([k, v]) => `${k}=${v}`).join(', ') || 'not run (SKIP_FETCH)'}
- Rows with ≥1 fact mismatch (country/region/distillery/age/ABV): **${factMismatches.length}**
- Country granularity (Scotland/Wales vs United Kingdom): **${granularity.length}** — not an error, pick one convention
- Distilld states an age the catalogue lacks: **${missingAge.length}** · region likewise: **${missingRegion.length}**
${list(factMismatches, (r) => `- ${r.name} (${r.url || 'no url'})\n  ${(r.issues || []).join('\n  ')}`)}

### Fact mismatches by kind
- country: ${compared.filter((r) => issueKind(r, 'country')).length} · region: ${compared.filter((r) => issueKind(r, 'region')).length} · distillery: ${compared.filter((r) => issueKind(r, 'distillery')).length} · age: ${compared.filter((r) => issueKind(r, 'age')).length} · abv: ${compared.filter((r) => issueKind(r, 'abv')).length}

## Flavour-profile flags (heuristic, no LLM)
Rows flagged: **${profileFlagged.length}** (of which \`llm-only\`: ${llmOnlyFlagged}). Flags mean "Distilld tags/bars/description contradict the stored score" — review, then re-score those rows with \`assess-catalogue-distilld.js\`.
${list(profileFlagged, (r) => `- ${r.name} [${r.flavor_method || '?'}] ${r.flags.join('; ')}`)}

## Suggested fix order
1. Resolve exact duplicates (keep one id, repoint user whiskies — check references first).
2. Normalise literal \`"null"\` countries and the odd type value(s); enforce the type enum.
3. For fact mismatches: trust Distilld (it's the original source) — patch country/region/age/abv/distillery, snapshot first.
4. Backfill missing age/region from Distilld where its verdict is missing-in-catalogue.
5. Re-score profile-flagged rows from Distilld (assess script), llm-only first.
6. Decide one country convention for UK constituents.
`
  writeFileSync(REPORT_FILE, md)
}

function tally2(rows, key) {
  return rows.reduce((m, r) => { const v = r[key] ?? '(null)'; m[v] = (m[v] || 0) + 1; return m }, {})
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href
if (isMain) main().catch((err) => { console.error('[audit] fatal:', err); process.exit(1) })
