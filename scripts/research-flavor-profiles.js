/**
 * research-flavor-profiles.js
 *
 * Re-assesses catalogue flavour profiles from published tasting notes instead
 * of model memory:
 *   1. TinyFish Search finds candidate pages; TinyFish Fetch returns their text
 *   2. Gemini scores the profile using ONLY those page excerpts, citing source ids
 *   3. A profile is written only when it cites real sources and is confident enough;
 *      otherwise the existing scores are kept and the row is marked as researched.
 *
 * Every overwritten profile is copied to catalogue.flavor_previous first.
 *
 * Required env:
 *   SUPABASE_URL, SUPABASE_SERVICE_KEY, GEMINI_KEY, TINYFISH_API_KEY
 * Optional env:
 *   BATCH_LIMIT         whiskies per run (default 250; 3 URLs each = 750 of the 1,000/day free Fetch URLs, up to 6 each when the first pages are thin)
 *   RESEARCH_AFTER_DAYS re-research rows older than this (default 90)
 *   MIN_CONFIDENCE      0-1 threshold to overwrite (default 0.6)
 *   SINGLE_ID           process one catalogue id only
 *   DRY_RUN             "true" prints decisions without writing
 */

import { createClient } from '@supabase/supabase-js'
import { createTinyFishClient, QuotaError, fetchTextDirect } from './lib/tinyfish.js'
import {
  buildSearchQuery, buildSiteSearchQuery, rankHits, gatherSources, filterSources, buildExtractionPrompt, parseExtraction,
  decideUpdate, toCatalogueUpdate, toResearchedNoChange, expressionMatches,
} from './lib/flavor.js'

const env = process.env
const SUPABASE_URL         = env.SUPABASE_URL
const SUPABASE_SERVICE_KEY = env.SUPABASE_SERVICE_KEY
const GEMINI_KEY           = env.GEMINI_KEY
const TINYFISH_API_KEY     = env.TINYFISH_API_KEY
const BATCH_LIMIT          = parseInt(env.BATCH_LIMIT || '250', 10)
const PAGES_PER_WHISKY     = 3   // first fetch wave per whisky; keeps us inside the 1,000 URLs/day free Fetch cap
const MAX_PAGES_PER_WHISKY = 6   // extra waves only when the first pages give fewer than MIN_SOURCES usable texts
const MIN_SOURCES          = 2
const RESEARCH_AFTER_DAYS  = parseInt(env.RESEARCH_AFTER_DAYS || '90', 10)
const MIN_CONFIDENCE       = parseFloat(env.MIN_CONFIDENCE || '0.6')
const SINGLE_ID            = env.SINGLE_ID ? parseInt(env.SINGLE_ID, 10) : null
const DRY_RUN              = env.DRY_RUN === 'true'

const GEMINI_MODEL    = 'gemma-4-26b-a4b-it'   // gemini-3.8-flash allows only 5 RPM on this key
const GEMINI_SLEEP_MS = 3000   // ~20 requests/min, well inside Gemma's free limits

const COLUMNS = 'id, name, distillery, country, region, type, age, abv, nose, palate, ' +
  // flavor_model/flavor_history are added by the 20261218 migration and are
  // intentionally NOT selected here: selecting a missing column kills the
  // whole batch pre-migration (the save() path strips them on write instead).
  'dulzor, ahumado, cuerpo, frutado, especiado, flavor_researched_at, flavor_previous, flavor_method'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !GEMINI_KEY || !TINYFISH_API_KEY) {
  console.error('[error] Missing SUPABASE_URL, SUPABASE_SERVICE_KEY, GEMINI_KEY or TINYFISH_API_KEY')
  process.exit(1)
}

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
const tinyfish = createTinyFishClient({ apiKey: TINYFISH_API_KEY })

async function askGemini(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`
  // maxOutputTokens covers any reasoning the model writes before the JSON answer.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 4096 },
      }),
      signal: AbortSignal.timeout(120_000),
    })
    if (res.status === 429) throw new QuotaError('Gemini rate limit / quota exceeded')
    if ((res.status === 500 || res.status === 503) && attempt < 3) {
      await sleep(15_000 * 2 ** attempt)   // "high demand" overloads are usually brief
      continue
    }
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const data = await res.json()
    return data.candidates?.[0]?.content?.parts?.[0]?.text || ''
  }
}

async function loadBatch(nowIso) {
  if (SINGLE_ID) {
    const { data, error } = await sb.from('catalogue').select(COLUMNS).eq('id', SINGLE_ID)
    if (error) throw error
    return data || []
  }
  const cutoff = new Date(Date.now() - RESEARCH_AFTER_DAYS * 86_400_000).toISOString()
  const { data, error } = await sb
    .from('catalogue')
    .select(COLUMNS)
    .or(`flavor_researched_at.is.null,flavor_researched_at.lt."${cutoff}"`)
    .order('flavor_researched_at', { ascending: true, nullsFirst: true })
    .limit(BATCH_LIMIT)
  if (error) throw error
  return data || []
}

async function save(w, patch) {
  if (DRY_RUN) return
  const { error } = await sb.from('catalogue').update(patch).eq('id', w.id)
  if (error) {
    // Pre-migration databases lack flavor_history/flavor_model columns:
    // retry once without them instead of failing the whole batch.
    if (/flavor_history|flavor_model/.test(error.message || '')) {
      const { flavor_history, flavor_model, ...rest } = patch
      const { error: retryError } = await sb.from('catalogue').update(rest).eq('id', w.id)
      if (retryError) throw retryError
      return
    }
    throw error
  }
}

export async function researchOne(w, nowIso) {
  const waveOpts = { wave: PAGES_PER_WHISKY, maxPages: MAX_PAGES_PER_WHISKY, minSources: MIN_SOURCES }
  const hits = rankHits(await tinyfish.search(buildSearchQuery(w), { numResults: 6 }), w)
  let sources = (await gatherSources(hits, (urls) => tinyfish.fetchText(urls), waveOpts))
    .filter((src) => expressionMatches(w, src))

  // Thin generic results: targeted search of the big whisky databases
  // (Whiskybase / WhiskyFun / Distiller) via TinyFish's index.
  if (sources.length < MIN_SOURCES) {
    const hits2 = rankHits(await tinyfish.search(buildSiteSearchQuery(w), { numResults: 6 }), w)
    const fresh = hits2.filter((h) => !hits.some((x) => x.url === h.url))
    if (fresh.length) {
      const more = (await gatherSources(fresh, (urls) => tinyfish.fetchText(urls), waveOpts))
        .filter((src) => expressionMatches(w, src))
      sources = filterSources([...sources, ...more])
    }
  }

  // Last resort within quota: direct-fetch the top generic hits.
  if (sources.length < MIN_SOURCES) {
    const direct = await fetchTextDirect(hits.slice(0, 3).map((h) => h.url))
    sources = filterSources([...sources, ...direct.filter((src) => expressionMatches(w, src))])
  }

  if (sources.length === 0) {
    await save(w, toResearchedNoChange({ confidence: null, sources: [] }, nowIso))
    return { outcome: 'no-sources' }
  }

  const raw = await askGemini(buildExtractionPrompt(w, sources))
  await sleep(GEMINI_SLEEP_MS)
  const x = parseExtraction(raw, sources)
  const decision = decideUpdate(x, { minConfidence: MIN_CONFIDENCE })

  if (decision.apply) {
    await save(w, toCatalogueUpdate(x, w, nowIso, { decision, model: GEMINI_MODEL }))
    return { outcome: 'updated', x, scores: x.scores }
  }
  await save(w, toResearchedNoChange(x, nowIso))
  return { outcome: 'kept', why: decision.why, x }
}

async function main() {
  console.log('[research] Dram Journal — web-grounded flavour profiles')
  console.log(`    batch=${BATCH_LIMIT} reresearch_after=${RESEARCH_AFTER_DAYS}d min_confidence=${MIN_CONFIDENCE} dry_run=${DRY_RUN}`)

  const nowIso = new Date().toISOString()
  const rows = await loadBatch(nowIso)
  console.log(`    ${rows.length} whisky(ies) to research\n`)

  const tally = { updated: 0, kept: 0, 'no-sources': 0, error: 0 }

  for (const [i, w] of rows.entries()) {
    const label = `[${i + 1}/${rows.length}] #${w.id} ${w.name}`
    try {
      const r = await researchOne(w, new Date().toISOString())
      tally[r.outcome]++
      if (r.outcome === 'updated') {
        console.log(`${label}\n    ✓ updated (confidence ${r.x.confidence}) ${JSON.stringify(r.scores)}\n    sources: ${r.x.sources.map((s) => s.url).join(' ')}`)
      } else if (r.outcome === 'kept') {
        console.log(`${label}\n    · kept existing profile: ${r.why}`)
      } else {
        console.log(`${label}\n    · no usable sources found`)
      }
    } catch (err) {
      if (err instanceof QuotaError) {
        console.error(`\n[research] stopping: ${err.message}. Remaining rows are picked up next run.`)
        break
      }
      tally.error++
      console.error(`${label}\n    ✗ ${err.message}`)
      // Stamp it so one bad row can't block the queue, but back-date the stamp so
      // it is retried tomorrow instead of after RESEARCH_AFTER_DAYS.
      const retryAt = new Date(Date.now() - (RESEARCH_AFTER_DAYS - 1) * 86_400_000).toISOString()
      await save(w, toResearchedNoChange(null, retryAt)).catch(() => {})
    }
  }

  console.log('\n[research] done:', JSON.stringify(tally))
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href
if (isMain) main().catch((err) => {
  console.error('[research] fatal:', err)
  process.exit(1)
})
