// Pure taste-twin matching for the weekly e-mail job. Mirrors the SQL used by
// get_taste_matches (supabase/migrations/20261223_taste_twins.sql) closely
// enough for a digest preview: common rated bottles, flavour-vector distance,
// shared distilleries/origins and wishlist overlap. No DB access here — the
// caller supplies every user's journal/wishlist rows (service-role read).

const ATTRS = ['dulzor', 'ahumado', 'cuerpo', 'frutado', 'especiado']
const DISTANCE_MAX = 11.18 // sqrt(5 attrs * 5^2) — worst-case flavour distance

export function discoveryMode(metadata) {
  const mode = metadata?.taste_discovery
  if (['private', 'matches', 'public'].includes(mode)) return mode
  return metadata?.public_profile === true || metadata?.public_profile === 'true' ? 'public' : 'private'
}

export function displayNameFor(user) {
  const meta = user?.user_metadata || {}
  const explicit = String(meta.display_name || '').trim().slice(0, 40)
  if (explicit) return explicit
  const local = String(user?.email || '').split('@')[0].replace(/[._-]+/g, ' ').trim()
  return local.replace(/\b\w/g, c => c.toUpperCase()) || 'A fellow drinker'
}

/** Same evidence rule as the app: enough data to make matching meaningful. */
export function tasteEvidence(journal = []) {
  const rows = (journal || []).filter(w => (w.list || 'journal') === 'journal')
  const ratedCount = rows.filter(w => Number(w.rating) > 0).length
  const flavourCount = rows.filter(w => ATTRS.every(a => Number(w[a]) > 0)).length
  return { ratedCount, flavourCount, enough: ratedCount >= 5 || flavourCount >= 3 }
}

/**
 * True for private users who have enough data to be matched and should see
 * an opt-in prompt (digest email / in-app) — not yet discoverable.
 */
export function tasteOptInEligible(user, buckets = {}) {
  if (!user || discoveryMode(user.user_metadata) !== 'private') return false
  const journal = buckets.journal || buckets.whiskies || []
  return tasteEvidence(journal).enough
}

function bottleKey(w) {
  if (w.catalogue_id) return `c:${w.catalogue_id}`
  return `n:${String(w.name || '').trim().toLowerCase()}|${String(w.distillery || '').trim().toLowerCase()}`
}

function ratedByKey(journal) {
  const map = new Map()
  for (const w of journal || []) {
    if (Number(w.rating) > 0) map.set(bottleKey(w), w)
  }
  return map
}

function flavourProfile(journal) {
  const profile = {}
  for (const a of ATTRS) {
    const scored = (journal || []).filter(w => Number(w[a]) > 0)
    profile[a] = scored.length ? scored.reduce((s, w) => s + Number(w[a]), 0) / scored.length : 0
  }
  profile.scored_count = (journal || []).filter(w => ATTRS.some(a => Number(w[a]) > 0)).length
  return profile
}

function distinctValues(rows, field) {
  return new Set((rows || []).map(w => String(w[field] || '').trim().toLowerCase()).filter(Boolean))
}

function matchOne(me, candidate, byUser) {
  const mine = byUser[me.id] || { journal: [], wishlist: [] }
  const theirs = byUser[candidate.id] || { journal: [], wishlist: [] }
  const myRated = ratedByKey(mine.journal)
  const theirRated = ratedByKey(theirs.journal)

  let common = 0
  let diffSum = 0
  const loved = []
  for (const [key, myW] of myRated) {
    const theirW = theirRated.get(key)
    if (!theirW) continue
    common++
    diffSum += Math.abs(Number(myW.rating) - Number(theirW.rating))
    if (Number(myW.rating) >= 4 && Number(theirW.rating) >= 4) loved.push(theirW.name || myW.name)
  }
  const avgDiff = common ? diffSum / common : null

  const myWish = new Map((mine.wishlist || []).map(w => [bottleKey(w), w]))
  const wishNames = []
  for (const w of theirs.wishlist || []) {
    const mineW = myWish.get(bottleKey(w))
    if (mineW) wishNames.push(w.name || mineW.name)
  }

  const sharedDistilleries = [...distinctValues(theirs.journal, 'distillery')]
    .filter(d => distinctValues(mine.journal, 'distillery').has(d))
  const sharedOrigins = [...distinctValues(theirs.journal, 'origin')]
    .filter(o => distinctValues(mine.journal, 'origin').has(o))

  const myProfile = flavourProfile(mine.journal)
  const theirProfile = flavourProfile(theirs.journal)
  let flavourScore = null
  if (myProfile.scored_count >= 3 && theirProfile.scored_count >= 3) {
    const distSq = ATTRS.reduce((s, a) => s + (myProfile[a] - theirProfile[a]) ** 2, 0)
    flavourScore = Math.max(0, 100 * (1 - Math.sqrt(distSq) / DISTANCE_MAX))
  }
  const ratingScore = common ? Math.max(0, 100 - (avgDiff / 4) * 100) : null
  const overlapScore = Math.min(100,
    sharedDistilleries.length * 12 + sharedOrigins.length * 8 + wishNames.length * 18 + loved.length * 10)

  let score
  if (ratingScore != null && flavourScore != null) score = ratingScore * 0.5 + flavourScore * 0.3 + overlapScore * 0.2
  else if (ratingScore != null) score = ratingScore * 0.7 + overlapScore * 0.3
  else if (flavourScore != null) score = flavourScore * 0.7 + overlapScore * 0.3
  else score = overlapScore
  score = Math.round(score)

  let kind
  if (common >= 3 && avgDiff != null && avgDiff >= 1.8) kind = 'opposite'
  else if (score >= 80 && (common >= 3 || theirProfile.scored_count >= 5)) kind = 'twin'
  else if (score >= 60) kind = 'kindred'
  else kind = 'explorer'

  const enoughFlavour = myProfile.scored_count >= 3 && theirProfile.scored_count >= 3
    && (wishNames.length >= 1 || sharedDistilleries.length >= 1)
  const enough = common >= 2 || (common >= 1 && loved.length >= 1) || enoughFlavour || wishNames.length >= 2

  return {
    user_id: candidate.id,
    display_name: displayNameFor(candidate),
    kind,
    score,
    common_rated_count: common,
    avg_rating_diff: avgDiff == null ? null : +avgDiff.toFixed(2),
    shared_loved_names: [...new Set(loved)].sort(),
    shared_wishlist_count: wishNames.length,
    shared_wishlist_names: [...new Set(wishNames)].sort(),
    shared_distilleries: sharedDistilleries.sort(),
    flavour_profile: theirProfile,
    _enough: enough,
  }
}

/**
 * Top taste matches for one user. `excludeIds` hides people the user already
 * follows (the digest should surface *new* palates) plus dismissals.
 */
export function computeTasteMatches({ user, users = [], byUser = {}, excludeIds = new Set(), limit = 3 }) {
  if (!user || discoveryMode(user.user_metadata) === 'private') return []
  const excluded = excludeIds instanceof Set ? excludeIds : new Set(excludeIds || [])
  return users
    .filter(u => u.id !== user.id && !excluded.has(u.id) && discoveryMode(u.user_metadata) !== 'private')
    .map(u => matchOne(user, u, byUser))
    .filter(m => m._enough && m.kind !== 'opposite')
    .sort((a, b) => b.score - a.score || b.common_rated_count - a.common_rated_count)
    .slice(0, Math.max(1, limit))
    .map(({ _enough, ...m }) => m)
}
