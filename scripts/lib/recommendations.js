// Deterministic recommendation scoring (see docs/ENGAGEMENT_REVIEW.md §1).
// Pure functions only — no DB, no env — so the weekly job and one-off tests
// share exactly the same logic. The LLM no longer picks or scores bottles;
// catalogue fields in the payload always come from catalogue rows.

export const REC_ATTRS = ['dulzor', 'ahumado', 'cuerpo', 'frutado', 'especiado']

const DAY = 86_400_000

export function parsePriceAvg(band) {
  if (!band) return null
  const nums = String(band).match(/\d+(?:[.,]\d+)?/g)?.map((s) => Number(s.replace(',', '.')))
  if (!nums?.length) return null
  return nums.reduce((a, b) => a + b, 0) / nums.length
}

const norm = (s) => String(s || '').toLowerCase().trim()

function recencyWeight(entry, now) {
  const t = new Date(entry.date || entry.created_at || now).getTime()
  if (!Number.isFinite(t)) return 1
  const ageDays = Math.max(0, (now - t) / DAY)
  return Math.pow(0.5, ageDays / 365) // ~1yr half-life
}

function ratingWeight(entry) {
  if (entry.rating == null) return 0.6
  return Math.min(1, Math.max(0.2, (entry.rating - 2) / 2))
}

/** User taste vector from journal entries the user actually engaged with. */
export function tasteVector(journal, now = Date.now()) {
  const sums = Object.fromEntries(REC_ATTRS.map((a) => [a, 0]))
  const typeScore = {}
  let totalW = 0
  let priceSum = 0, priceW = 0

  for (const w of journal || []) {
    const hasAttrs = REC_ATTRS.some((a) => (w[a] ?? 0) > 0)
    // Bottles with no flavour signal at all still count for type/price.
    const engageBoost = (w.rating != null || w.notes) ? 1.25 : 1
    const weight = recencyWeight(w, now) * ratingWeight(w) * engageBoost
    if (hasAttrs) {
      for (const a of REC_ATTRS) sums[a] += (w[a] ?? 0) * weight
      totalW += weight
    }
    if (w.type) typeScore[w.type] = (typeScore[w.type] || 0) + weight
    const p = parsePriceAvg(w.price)
    if (p != null) { priceSum += p * weight; priceW += weight }
  }

  const typeTotal = Object.values(typeScore).reduce((a, b) => a + b, 0) || 1
  return {
    vector: Object.fromEntries(REC_ATTRS.map((a) => [a, totalW ? sums[a] / totalW : 0])),
    weight: totalW,
    typeAffinity: Object.fromEntries(Object.entries(typeScore).map(([t, v]) => [t, v / typeTotal])),
    priceAvg: priceW ? priceSum / priceW : null,
    distilleries: new Set((journal || []).map((w) => norm(w.distillery)).filter(Boolean)),
  }
}

function attrDistance(c, vector) {
  let sum = 0, n = 0
  for (const a of REC_ATTRS) {
    if (c[a] == null) continue
    sum += (c[a] - vector[a]) ** 2
    n++
  }
  return n ? Math.sqrt(sum / n) : null
}

export function candidateScore(c, taste) {
  const d = attrDistance(c, taste.vector)
  if (d == null) return -100 // no flavour signal: lowest-priority fallback pick
  let score = -d
  score += 0.35 * (taste.typeAffinity[c.type] || 0)
  if (c.distillery && !taste.distilleries.has(norm(c.distillery))) score += 0.08 // novelty
  const cp = parsePriceAvg(c.price_band)
  if (taste.priceAvg != null && cp != null) {
    score -= 0.3 * Math.min(1, Math.abs(cp - taste.priceAvg) / 50)
  }
  return score
}

function reasonText(locale, cand, neighbours) {
  const star = (n) => '★'.repeat(Math.max(0, Math.min(5, Math.round(n || 0))))
  if (locale === 'es') {
    return neighbours.length
      ? `Cercano a ${neighbours.map((w) => `${w.name} ${star(w.rating)}`).join(' y ')} en tu diario, con un perfil que aún no has explorado.`
      : 'Un buen punto de partida para ampliar tu diario con nuevos sabores.'
  }
  return neighbours.length
    ? `Close to ${neighbours.map((w) => `${w.name} ${star(w.rating)}`).join(' and ')} in your journal, with a profile you haven't explored yet.`
    : 'A good starting point for widening your journal with new flavours.'
}

function toPayload(c, reason) {
  return {
    name: c.name,
    distillery: c.distillery || '—',
    origin: [c.region, c.country].filter(Boolean).join(', '),
    type: c.type || 'other',
    age: c.age || null,
    price: c.price_band || null,
    reason,
    ...Object.fromEntries(REC_ATTRS.map((a) => [a, c[a] ?? 0])),
    catalogue_id: c.id,
    photo_url: c.photo_url ?? null,
  }
}

/** Seeded shuffle (stable per user+week) for the no-taste fallback. */
function seededShuffle(arr, seedStr) {
  let h = 2166136261
  for (const ch of seedStr) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return ((h >>> 0) % 100000) / 100000 }
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Select up to `count` recommendations.
 * impressions: [{catalogue_id, action, created_at}] for this user.
 */
export function selectRecommendations({ catalogue = [], journal = [], wishlist = [], impressions = [], locale = 'en', count = 3, now = Date.now(), seed = '' }) {
  const ownedIds = new Set([...journal, ...wishlist].map((w) => w.catalogue_id).filter(Boolean))
  const ownedNames = new Set([...journal, ...wishlist].map((w) => norm(w.name)))
  const shownRecent = new Set(
    impressions
      .filter((i) => i.action === 'dismissed_other' || new Date(i.created_at).getTime() > now - 56 * DAY)
      .map((i) => i.catalogue_id)
      .filter(Boolean),
  )
  const available = catalogue.filter((c) =>
    !ownedIds.has(c.id) && !ownedNames.has(norm(c.name)) && !shownRecent.has(c.id))

  const taste = tasteVector(journal, now)

  // No taste signal yet (new user / unscored journal): honest starter picks.
  if (!taste.weight) {
    const inBand = available.filter((c) => {
      const p = parsePriceAvg(c.price_band)
      return p != null && p >= 35 && p <= 70 && REC_ATTRS.some((a) => c[a] != null)
    })
    const pool = inBand.length >= count ? inBand : available
    return seededShuffle(pool, seed).slice(0, count).map((c) =>
      toPayload(c, locale === 'es'
        ? 'Un punto de partida popular para ampliar tu diario con nuevos sabores.'
        : 'A popular starting point for widening your journal with new flavours.'))
  }

  const scored = available
    .map((c) => ({ c, score: candidateScore(c, taste) }))
    .sort((a, b) => b.score - a.score)

  const picks = []
  const usedDistilleries = new Set()
  const greedy = (list) => {
    for (const { c } of list) {
      if (picks.length >= count - 1) break
      const d = norm(c.distillery)
      if (d && usedDistilleries.has(d)) continue
      picks.push(c)
      if (d) usedDistilleries.add(d)
    }
  }
  greedy(scored)
  // Exploration slot: best remaining candidate from a new type, else fill.
  if (picks.length < count) {
    const pickedTypes = new Set(picks.map((c) => c.type))
    const explore = scored.find(({ c }) => !picks.includes(c) && !pickedTypes.has(c.type))
    const fill = scored.find(({ c }) => !picks.includes(c))
    const third = explore || fill
    if (third) picks.push(third.c)
  }
  while (picks.length < count) {
    const next = scored.find(({ c }) => !picks.includes(c))
    if (!next) break
    picks.push(next.c)
  }

  return picks.map((c) => {
    const neighbours = [...journal]
      .filter((w) => REC_ATTRS.some((a) => (w[a] ?? 0) > 0))
      .map((w) => ({ w, d: attrDistance(c, Object.fromEntries(REC_ATTRS.map((a) => [a, w[a] ?? 0]))) }))
      .filter((x) => x.d != null)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
      .map((x) => x.w)
    return toPayload(c, reasonText(locale, c, neighbours))
  })
}
