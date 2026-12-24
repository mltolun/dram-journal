import { ATTRS } from './constants.js'

// Pure helpers for taste-twin discovery. The server RPC returns aggregates
// only (no other user's journal rows); these helpers turn that payload into
// human labels, reasons and privacy-aware UI state.

export const TASTE_DISCOVERY_MODES = ['private', 'matches', 'public']

export function discoveryModeFromMetadata(metadata) {
  const mode = metadata?.taste_discovery
  if (TASTE_DISCOVERY_MODES.includes(mode)) return mode
  // Back-compat: the original opt-in was a boolean public_profile flag.
  return metadata?.public_profile === true || metadata?.public_profile === 'true' ? 'public' : 'private'
}

export function isDiscoverable(metadata) {
  return discoveryModeFromMetadata(metadata) !== 'private'
}

export function displayNameFromEmail(email, fallback = 'Dram friend') {
  const local = String(email || '').split('@')[0].replace(/[._-]+/g, ' ').trim()
  if (!local) return fallback
  return local.replace(/\b\w/g, c => c.toUpperCase())
}

export function displayLabel(person, fallback = 'Dram friend') {
  if (!person) return fallback
  return person.display_name || displayNameFromEmail(person.email, fallback) || fallback
}

export function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('') || '?'
}

// Average flavour profile for a journal, per attribute, over entries where
// that attribute was scored (>0). Mirrors the server-side flavour profile.
export function flavourProfileFor(whiskies = []) {
  const journal = (whiskies || []).filter(w => (w.list || 'journal') === 'journal')
  const profile = {}
  for (const a of ATTRS) {
    const scored = journal.filter(w => (w[a] ?? 0) > 0)
    profile[a] = scored.length ? +(scored.reduce((s, w) => s + Number(w[a]), 0) / scored.length).toFixed(2) : 0
  }
  profile.count = journal.filter(w => ATTRS.every(a => (w[a] ?? 0) > 0)).length
  profile.scoredCount = journal.filter(w => ATTRS.some(a => (w[a] ?? 0) > 0)).length
  return profile
}

export function tasteEvidence(whiskies = []) {
  const journal = (whiskies || []).filter(w => (w.list || 'journal') === 'journal')
  const ratedCount = journal.filter(w => w.rating != null && Number(w.rating) > 0).length
  const flavour = flavourProfileFor(whiskies)
  return {
    ratedCount,
    flavourCount: flavour.count,
    enough: ratedCount >= 5 || flavour.count >= 3,
  }
}

export function isMilestone(evidence) {
  return evidence.ratedCount >= 10 || evidence.flavourCount >= 3
}

// Bands instead of fake precision: the UI never shows a raw percentage.
export function matchKind(match) {
  if (!match) return 'explorer'
  if (match.kind) return match.kind
  const score = Number(match.score ?? 0)
  if (score >= 80) return 'twin'
  if (score >= 60) return 'kindred'
  return 'explorer'
}

export function kindLabelKey(kind) {
  return {
    twin: 'tasteTwin',
    kindred: 'tasteKindred',
    explorer: 'tasteExplorer',
    opposite: 'tasteOpposite',
  }[kind] || 'tasteExplorer'
}

// The two attributes where both palates score highest (candidate profile),
// phrased by the caller with localised attribute labels.
export function topAttributes(profile, n = 2) {
  if (!profile) return []
  return ATTRS
    .map(a => ({ key: a, value: Number(profile[a]) || 0 }))
    .filter(x => x.value >= 3)
    .sort((a, b) => b.value - a.value)
    .slice(0, n)
    .map(x => x.key)
}

// Biggest flavour gaps between two profiles, for the "where you split" row.
export function flavourSplits(mine, theirs, n = 2) {
  if (!mine || !theirs) return []
  return ATTRS
    .map(a => ({ key: a, gap: Math.abs((Number(mine[a]) || 0) - (Number(theirs[a]) || 0)) }))
    .filter(x => x.gap >= 1.5)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, n)
    .map(x => x.key)
}

export function joinNames(names = [], andWord = 'and') {
  const clean = [...new Set((names || []).filter(Boolean))]
  if (!clean.length) return ''
  if (clean.length === 1) return clean[0]
  if (clean.length === 2) return `${clean[0]} ${andWord} ${clean[1]}`
  return `${clean.slice(0, -1).join(', ')} ${andWord} ${clean[clean.length - 1]}`
}

// Build plain-English reasons from a match payload. `t` is the locale object;
// attribute names come from t.attrs.
export function matchReasons(match, t, limit = 3) {
  if (!match || !t) return []
  const reasons = []
  const loved = match.shared_loved_names || []
  if (loved.length) reasons.push(t.tasteReasonLoved(joinNames(loved.slice(0, 3), t.andWord || 'and')))
  if (match.common_rated_count >= 3 && Number(match.avg_rating_diff ?? 99) <= 1) {
    reasons.push(t.tasteReasonAgree(match.common_rated_count))
  }
  const tops = topAttributes(match.flavour_profile).map(a => t.attrs?.[a] || a)
  if (tops.length && match.kind !== 'opposite') {
    reasons.push(t.tasteReasonFlavour(joinNames(tops.map(x => x.toLowerCase()), t.andWord || 'and')))
  }
  const distilleries = match.shared_distilleries || []
  if (distilleries.length) reasons.push(t.tasteReasonDistilleries(joinNames(distilleries.slice(0, 2), t.andWord || 'and')))
  if (match.shared_wishlist_count > 0) {
    reasons.push(t.tasteReasonWishlist(match.shared_wishlist_count))
  }
  return reasons.slice(0, limit)
}

export function relationshipLabelKey(match) {
  return {
    accepted: 'tasteFollowing',
    pending_outgoing: 'tasteRequestSent',
    pending_incoming: 'tasteWantsToFollowYou',
    follower: 'tasteFollowsYou',
  }[match?.relationship] || null
}
