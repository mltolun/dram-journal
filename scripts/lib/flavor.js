// Pure helpers for the web-grounded flavour profile job.
// The model may only score from source text we fetched; it cites sources by id
// (S1, S2, …), and we map ids back to URLs ourselves so it can't invent citations.

export const SCORE_KEYS = ['dulzor', 'ahumado', 'cuerpo', 'frutado', 'especiado']

// Tasting-focused sites are ranked first; anything else is still usable.
const PREFERRED_DOMAINS = [
  'whiskybase.com', 'whiskyfun.com', 'malt.io', 'distiller.com', 'whiskyadvocate.com',
  'whiskymag.com', 'whisky-news.com', 'malts.com', 'connosr.com', 'scotchwhisky.com',
  'whiskyexchange.com', 'masterofmalt.com', 'whiskybuyer.com', 'whisky.com',
]

const clamp01 = (v) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0
}

const clampScore = (v) => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(5, Math.max(0, Math.round(n))) : null
}

const str = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()

export function buildSiteSearchQuery(w) {
  const name = str(w.name)
  const dist = str(w.distillery)
  const distIsInName = dist && name.toLowerCase().includes(dist.toLowerCase())
  return `(site:whiskybase.com OR site:whiskyfun.com OR site:distiller.com) ${name} ${dist && !distIsInName ? dist : ''}`.trim()
}

/** Pages about buying whisky rarely describe tasting it; require real signals. */
export function hasTastingSignal(text) {
  const hits = new Set(String(text || '').toLowerCase().match(/\b(nose|palate|aroma|tasting|finish|mouthfeel)\b/g) || [])
  return hits.size >= 2
}

export function buildSearchQuery(w) {
  const name = str(w.name)
  const dist = str(w.distillery)
  const distIsInName = dist && name.toLowerCase().includes(dist.toLowerCase())
  // Unquoted on purpose: TinyFish Search returns 0 hits for quoted phrases.
  return [name, dist && !distIsInName ? dist : '', 'whisky tasting notes nose palate']
    .filter(Boolean)
    .join(' ')
}

function domainRank(url) {
  let host = ''
  try { host = new URL(url).hostname.replace(/^www\./, '') } catch { return 1 }
  return PREFERRED_DOMAINS.some((d) => host === d || host.endsWith('.' + d)) ? 0 : 1
}

/** Keeps usable, de-duplicated pages with enough text to contain tasting notes. */
export function filterSources(results, { minChars = 400, max = 5 } = {}) {
  const seen = new Set()
  const usable = []
  for (const r of results || []) {
    const url = String(r.url || '')
    if (!/^https?:\/\//i.test(url)) continue
    const text = str(r.text)
    if (text.length < minChars) continue
    if (!hasTastingSignal(text)) continue
    const key = url.replace(/#.*$/, '').replace(/\/$/, '').toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    usable.push({ url, title: str(r.title), text })
  }
  // Stable sort: preferred tasting sites first, search relevance order otherwise.
  usable.sort((a, b) => domainRank(a.url) - domainRank(b.url))
  return usable.slice(0, max)
}

const NAME_STOPWORDS = new Set([
  'the', 'and', 'of', 'single', 'malt', 'whisky', 'whiskey', 'scotch', 'years', 'year', 'old', 'aged',
])

const stripAccents = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Distinctive words of the bottle name, used to tell expressions apart. */
export function nameTokens(w) {
  const words = stripAccents(str(w.name).toLowerCase()).split(/[^a-z0-9]+/)
  return [...new Set(words.filter((t) => t.length > 1 && !NAME_STOPWORDS.has(t)))]
}

/** Orders search hits: pages whose title or snippet names this expression first, tasting sites before the rest. */
export function rankHits(hits, w) {
  const tokens = nameTokens(w)
  const matches = (h) => {
    const text = stripAccents(`${h.title || ''} ${h.snippet || ''}`.toLowerCase())
    return tokens.filter((t) => text.includes(t)).length
  }
  return (hits || [])
    .filter((h) => /^https?:\/\//i.test(String(h.url || '')))
    .map((h, i) => ({ h, i, hit: matches(h), site: domainRank(h.url) }))
    .sort((a, b) => b.hit - a.hit || a.site - b.site || a.i - b.i)
    .map((x) => x.h)
}

/**
 * Fetches hits in waves of `wave` URLs. A later wave runs only while the pages
 * so far have fewer than `minSources` usable texts, and never past `maxPages` URLs.
 */
export async function gatherSources(hits, fetchPages, { wave = 3, maxPages = 6, minSources = 2 } = {}) {
  const limit = Math.min(hits.length, maxPages)
  let pages = []
  let sources = []
  for (let from = 0; from < limit; from += wave) {
    const urls = hits.slice(from, Math.min(from + wave, limit)).map((h) => h.url)
    pages = pages.concat(await fetchPages(urls))
    sources = filterSources(pages)
    if (sources.length >= minSources) break
  }
  return sources
}

/** The part of a page most likely to describe the whisky, capped at maxChars. */
export function excerpt(text, maxChars = 4000) {
  const t = String(text || '')
  if (t.length <= maxChars) return t
  const m = t.search(/\b(nose|palate|aroma|aromas|taste|tasting|finish)\b/i)
  const start = m > 300 ? m - 300 : 0
  return t.slice(start, start + maxChars)
}

export function buildExtractionPrompt(w, sources) {
  const ident = [
    str(w.name),
    w.distillery && `distillery: ${str(w.distillery)}`,
    w.age && `age: ${w.age}`,
    w.abv && `ABV: ${str(w.abv)}`,
    w.type && `style: ${str(w.type)}`,
  ].filter(Boolean).join('; ')

  const blocks = sources
    .map((s, i) => `[S${i + 1}] ${s.url}\n${excerpt(s.text)}`)
    .join('\n\n---\n\n')

  return `You score a whisky's flavour profile for a tasting journal.

WHISKY: ${ident}

RULES
- Use ONLY the SOURCES below. Do not use your own knowledge of this whisky.
- Only use sources that describe this exact expression (same name and age/cask/bottling). Ignore sources about a different expression.
- Scores are integers 0-5. dulzor = sweetness; ahumado = smoke or peat; cuerpo = body and mouthfeel weight; frutado = fruitiness; especiado = spice (pepper, ginger, cinnamon, oak spice).
- 0 = described as absent (for example "unpeated" means ahumado 0), 3 = clearly present, 5 = dominant. Use null only when the sources say nothing at all about that dimension.
- confidence from 0 to 1: 0.9 or more when two or more sources agree on this expression, about 0.6 for one clear source, below 0.5 if unsure.
- axis_confidence: same 0-1 scale per score axis (dulzor, ahumado, cuerpo, frutado, especiado); use null scores with low confidence when a dimension is unstated.
- Scale anchors: ahumado 0 = unpeated, 2 = detectable smoke, 5 = medicinal/dominant peat. dulzor 5 = overtly honeyed/sherry-sweet. cuerpo 5 = cask-strength weight. especiado counts pepper/ginger/oak spice, not smoke heat.
- sources_used: list only the source ids (S1, S2, …) you actually relied on.

Return ONLY JSON, no markdown:
{"found": true or false, "confidence": 0.0-1.0, "axis_confidence": {"dulzor": 0.0-1.0, "ahumado": 0.0-1.0, "cuerpo": 0.0-1.0, "frutado": 0.0-1.0, "especiado": 0.0-1.0}, "nose": "2-4 aroma words, comma separated", "palate": "2-4 taste words, comma separated", "scores": {"dulzor": 0-5 or null, "ahumado": 0-5 or null, "cuerpo": 0-5 or null, "frutado": 0-5 or null, "especiado": 0-5 or null}, "sources_used": ["S1"], "reason": "one short sentence"}

SOURCES
${blocks}`
}

/**
 * Gemma writes its reasoning before the answer, so the reply can contain other
 * braces. Take the last balanced {...} that parses: the answer comes last.
 */
export function extractJson(raw) {
  const text = String(raw || '').replace(/```json|```/gi, '')
  for (let end = text.lastIndexOf('}'); end >= 0; end = text.lastIndexOf('}', end - 1)) {
    let depth = 0
    for (let i = end; i >= 0; i--) {
      if (text[i] === '}') depth++
      else if (text[i] === '{' && --depth === 0) {
        try { return JSON.parse(text.slice(i, end + 1)) } catch { break }
      }
    }
  }
  throw new Error('no JSON object in model response')
}

export function parseExtraction(raw, sources) {
  const j = extractJson(raw)

  const byId = new Map(sources.map((s, i) => [`S${i + 1}`, s]))
  const ids = Array.isArray(j.sources_used) ? j.sources_used : []
  const used = [...new Set(ids.map((id) => str(id)))]
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((s) => ({ url: s.url, title: s.title }))

  const scores = Object.fromEntries(SCORE_KEYS.map((k) => [k, clampScore(j.scores?.[k])]))
  const overall = clamp01(j.confidence)
  const axisConfidence = Object.fromEntries(
    SCORE_KEYS.map((k) => [k, j.axis_confidence?.[k] != null ? clamp01(j.axis_confidence[k]) : overall]),
  )

  return {
    found: j.found === true,
    confidence: overall,
    axisConfidence,
    nose: str(j.nose),
    palate: str(j.palate),
    scores,
    sources: used,
    reason: str(j.reason),
  }
}

export function decideUpdate(x, { minConfidence = 0.6 } = {}) {
  if (!x.found) return { apply: false, why: 'sources do not describe this expression', axes: [] }
  if (x.sources.length === 0) return { apply: false, why: 'no usable sources cited', axes: [] }
  const confOf = (k) => x.axisConfidence?.[k] ?? x.confidence
  const axes = SCORE_KEYS.filter((k) => x.scores[k] !== null && confOf(k) >= minConfidence)
  if (!axes.length) {
    return { apply: false, why: `confidence ${x.confidence} below ${minConfidence} on every axis`, axes }
  }
  const missing = SCORE_KEYS.filter((k) => !axes.includes(k))
  return {
    apply: true,
    why: missing.length ? `partial: missing ${missing.join(', ')}` : 'ok',
    axes,
    applyNosePalate: x.confidence >= minConfidence,
  }
}

/**
 * Programmatic expression-identity pre-check (run before the model call):
 * a source is only usable when it plausibly describes THIS expression —
 * it names the distillery (or a distinctive name token) and, when both
 * sides state ABV, the strengths agree. Deliberately conservative:
 * silent sources pass, contradictory ones are dropped.
 */
export function expressionMatches(w, source) {
  const hay = stripAccents(`${source.title || ''} ${String(source.text || '').slice(0, 2500)}`.toLowerCase())
  const distWords = stripAccents(str(w.distillery).toLowerCase()).split(/[^a-z0-9]+/).filter((t) => t.length > 2)
  const tokens = nameTokens(w)
  const hasIdentity =
    distWords.some((t) => hay.includes(t)) || tokens.some((t) => hay.includes(t))
  if (!hasIdentity) return false
  // Distinctive expression tokens (e.g. "Uigeadail", "Ten") beyond the
  // distillery name must also appear — otherwise this is a different
  // expression from the same distillery being reviewed.
  const distinctive = tokens.filter((t) => !distWords.includes(t))
  if (distinctive.length && !distinctive.some((t) => hay.includes(t))) return false
  const wantAge = String(w.age || '').match(/\d+/)
  if (wantAge && distWords.length) {
    const ageNear = new RegExp(`\\b${wantAge[0]}\\b`)
    if (!ageNear.test(hay) && !tokens.some((t) => t === wantAge[0])) {
      // No age stated anywhere near the identity: only reject when the
      // source clearly discusses a different age statement.
      const otherAge = hay.match(/\b(\d{1,2})\s*(?:year|yo|yr)/)
      if (otherAge && otherAge[1] !== wantAge[0]) return false
    }
  }
  const wantAbv = parseFloat(String(w.abv || '').replace(',', '.'))
  if (Number.isFinite(wantAbv)) {
    const m = hay.match(/(\d{2}(?:\.\d)?)\s*%\s*(?:abv|alc)/) || hay.match(/abv[^0-9]{0,6}(\d{2}(?:\.\d)?)/)
    if (m && Math.abs(parseFloat(m[1]) - wantAbv) > 2) return false
  }
  return true
}

/** The row we overwrite, kept so a bad run can be reverted. */
export function snapshot(w, nowIso) {
  return {
    at: nowIso,
    nose: w.nose ?? null,
    palate: w.palate ?? null,
    dulzor: w.dulzor ?? null,
    ahumado: w.ahumado ?? null,
    cuerpo: w.cuerpo ?? null,
    frutado: w.frutado ?? null,
    especiado: w.especiado ?? null,
  }
}

export function toCatalogueUpdate(x, w, nowIso, { decision = null, model = null } = {}) {
  const axes = decision?.axes?.length ? decision.axes : SCORE_KEYS.filter((k) => x.scores[k] !== null)
  const prevEntries = Array.isArray(w.flavor_previous) ? w.flavor_previous
    : w.flavor_previous ? [w.flavor_previous] : []
  const snap = snapshot(w, nowIso)
  return {
    ...Object.fromEntries(axes.map((k) => [k, x.scores[k]])),
    ...(decision?.applyNosePalate === false ? {} : {
      nose: x.nose || w.nose || null,
      palate: x.palate || w.palate || null,
    }),
    status: true,
    flavor_method: 'web-research',
    flavor_sources: x.sources,
    flavor_confidence: x.confidence,
    ...(model ? { flavor_model: model } : {}),
    flavor_researched_at: nowIso,
    // Single-slot snapshot kept for compatibility; full history (capped)
    // lives in flavor_history, newest first.
    flavor_previous: snap,
    flavor_history: [{ ...snap, method: w.flavor_method ?? null, model: w.flavor_model ?? null }, ...prevEntries].slice(0, 10),
  }
}

/** Marks a whisky as researched without changing its scores. */
export function toResearchedNoChange(x, nowIso) {
  return {
    flavor_researched_at: nowIso,
    flavor_confidence: x?.confidence ?? null,
    flavor_sources: x?.sources ?? [],
  }
}
