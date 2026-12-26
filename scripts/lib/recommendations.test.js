import { describe, it, expect } from 'vitest'
import {
  parsePriceAvg,
  tasteVector,
  candidateScore,
  selectRecommendations,
  REC_ATTRS,
} from './recommendations.js'

const DAY = 86_400_000
const now = 1_700_000_000_000 // fixed clock for deterministic tests

let seq = 0
const nextId = () => `c-${++seq}`

const cat = (over = {}) => ({
  id: nextId(),
  name: `Catalogue ${seq}`,
  distillery: `Distillery ${seq}`,
  type: 'scotch',
  country: 'Scotland',
  region: 'Speyside',
  price_band: '€45',
  age: 10,
  dulzor: 2, ahumado: 2, cuerpo: 2, frutado: 2, especiado: 2,
  ...over,
})

const journalEntry = (over = {}) => ({
  catalogue_id: nextId(),
  name: `Journal ${seq}`,
  distillery: `Distillery ${seq}`,
  type: 'scotch',
  price: '€45',
  date: new Date(now).toISOString(),
  rating: 5,
  notes: 'nice',
  dulzor: 2, ahumado: 2, cuerpo: 2, frutado: 2, especiado: 2,
  ...over,
})

describe('parsePriceAvg', () => {
  it('averages the numbers found in a price band', () => {
    expect(parsePriceAvg('€35-€50')).toBeCloseTo(42.5)
    expect(parsePriceAvg('45')).toBe(45)
    expect(parsePriceAvg('€12')).toBe(12)
  })
  it('returns null for missing or unparsable bands', () => {
    expect(parsePriceAvg(null)).toBeNull()
    expect(parsePriceAvg(undefined)).toBeNull()
    expect(parsePriceAvg('')).toBeNull()
    expect(parsePriceAvg('free')).toBeNull()
  })
})

describe('tasteVector', () => {
  it('returns zero weight for an empty journal', () => {
    const t = tasteVector([], now)
    expect(t.weight).toBe(0)
    expect(Object.values(t.vector).every((v) => v === 0)).toBe(true)
    expect(t.priceAvg).toBeNull()
  })

  it('normalises a single scored entry to its own attribute values', () => {
    const j = [journalEntry({ dulzor: 5, ahumado: 0, cuerpo: 1, frutado: 0, especiado: 0, rating: 5 })]
    const t = tasteVector(j, now)
    expect(t.weight).toBeGreaterThan(0)
    expect(t.vector.dulzor).toBeCloseTo(5)
    expect(t.vector.ahumado).toBeCloseTo(0)
    expect(t.vector.cuerpo).toBeCloseTo(1)
  })

  it('weights a 5-star entry more than a 1-star entry', () => {
    const recent = journalEntry({ rating: 5, dulzor: 5 })
    const old = journalEntry({ rating: 1, dulzor: 0, date: new Date(now - 365 * DAY).toISOString() })
    const t = tasteVector([recent, old], now)
    // Both entries share the same attrs schema; recent 5★ should pull dulzor up.
    expect(t.vector.dulzor).toBeGreaterThan(2.5)
  })

  it('treats unrated entries as neutral-positive weight', () => {
    const rated = journalEntry({ rating: 5, dulzor: 5 })
    const unrated = journalEntry({ rating: null, dulzor: 5, notes: '' })
    const t = tasteVector([rated, unrated], now)
    expect(t.weight).toBeGreaterThan(0)
    expect(t.vector.dulzor).toBeCloseTo(5)
  })

  it('only counts flavour-bearing entries toward totalW', () => {
    const withAttrs = journalEntry({ dulzor: 5, rating: 5 })
    const noAttrs = journalEntry({ dulzor: 0, ahumado: 0, cuerpo: 0, frutado: 0, especiado: 0, rating: 5 })
    const t = tasteVector([withAttrs, noAttrs], now)
    expect(t.weight).toBeGreaterThan(0)
    expect(t.vector.dulzor).toBeCloseTo(5)
  })

  it('tracks type affinity and price average', () => {
    const j = [
      journalEntry({ type: 'bourbon', rating: 5, price: '€40', dulzor: 2, ahumado: 2, cuerpo: 2, frutado: 2, especiado: 2 }),
      journalEntry({ type: 'scotch', rating: 5, price: '€60', dulzor: 2, ahumado: 2, cuerpo: 2, frutado: 2, especiado: 2 }),
    ]
    const t = tasteVector(j, now)
    expect(t.typeAffinity.bourbon).toBeCloseTo(0.5)
    expect(t.typeAffinity.scotch).toBeCloseTo(0.5)
    expect(t.priceAvg).toBeCloseTo(50)
    expect(t.distilleries.has(j[0].distillery.toLowerCase())).toBe(true)
  })
})

describe('candidateScore', () => {
  const taste = tasteVector([
    journalEntry({ dulzor: 5, ahumado: 0, cuerpo: 1, frutado: 0, especiado: 0, rating: 5, type: 'scotch', price: '€45' }),
  ], now)

  it('scores a catalogue match on flavour distance', () => {
    const exact = cat({ dulzor: 5, ahumado: 0, cuerpo: 1, frutado: 0, especiado: 0, price_band: '€45' })
    const far = cat({ dulzor: 0, ahumado: 0, cuerpo: 1, frutado: 0, especiado: 0, price_band: '€45' })
    expect(candidateScore(exact, taste)).toBeGreaterThan(candidateScore(far, taste))
  })

  it('returns -100 for a catalogue bottle with no flavour attributes', () => {
    const noAttrs = cat({ dulzor: null, ahumado: null, cuerpo: null, frutado: null, especiado: null })
    expect(candidateScore(noAttrs, taste)).toBe(-100)
  })

  it('boosts the user\u2019s preferred type', () => {
    const same = cat({ type: 'scotch', dulzor: 5, price_band: '€45' })
    const other = cat({ type: 'bourbon', dulzor: 5, price_band: '€45' })
    expect(candidateScore(same, taste)).toBeGreaterThan(candidateScore(other, taste))
  })

  it('penalises price far from the journal average', () => {
    const near = cat({ price_band: '€45', dulzor: 5, price: '€45' })
    const far = cat({ price_band: '€200', dulzor: 5, price: '€200' })
    expect(candidateScore(near, taste)).toBeGreaterThan(candidateScore(far, taste))
  })

  it('adds a novelty bonus for unseen distilleries', () => {
    const newDist = cat({ distillery: 'New Distillery', dulzor: 5, price_band: '€45' })
    const knownDist = cat({ distillery: taste.distilleries.values().next().value, dulzor: 5, price_band: '€45' })
    expect(candidateScore(newDist, taste)).toBeGreaterThan(candidateScore(knownDist, taste))
  })
})

describe('selectRecommendations', () => {
  const owned = journalEntry({ rating: 5, dulzor: 5 })
  const availableScotch = cat({ dulzor: 5, price_band: '€45' })
  const availableBourbon = cat({ type: 'bourbon', dulzor: 5, price_band: '€45' })

  it('returns the no-taste fallback for a user with no scored flavour data', () => {
    const catalogue = [
      cat({ price_band: '€40', dulzor: 5 }),
      cat({ price_band: '€50', dulzor: 3 }),
      cat({ price_band: '€60', dulzor: 2 }),
      cat({ price_band: '€100', dulzor: 5 }), // out of band
      cat({ price_band: '€20', dulzor: 5 }),  // out of band
    ]
    const picks = selectRecommendations({ catalogue, journal: [], wishlist: [], impressions: [], count: 3, now, seed: 'u-1' })
    expect(picks.length).toBe(3)
    for (const p of picks) {
      expect(p.reason).toBe('A popular starting point for widening your journal with new flavours.')
      const price = parsePriceAvg(p.price)
      expect(price).toBeGreaterThanOrEqual(35)
      expect(price).toBeLessThanOrEqual(70)
    }
  })

  it('uses the Spanish fallback reason for es locale', () => {
    const catalogue = [cat({ price_band: '€40', dulzor: 5 })]
    const picks = selectRecommendations({ catalogue, journal: [], wishlist: [], impressions: [], count: 1, now, seed: 'u-2', locale: 'es' })
    expect(picks[0].reason).toContain('ampliar tu diario')
  })

  it('falls back to all available bottles when too few are in the starter band', () => {
    const catalogue = [cat({ price_band: '€200', dulzor: 5 })] // not in band
    const picks = selectRecommendations({ catalogue, journal: [], wishlist: [], impressions: [], count: 3, now, seed: 'u-3' })
    expect(picks.length).toBe(1)
  })

  it('excludes bottles already in the journal or wishlist', () => {
    const catalogue = [owned, availableScotch, availableBourbon]
    const picks = selectRecommendations({
      catalogue,
      journal: [owned],
      wishlist: [],
      impressions: [],
      count: 3,
      now,
      seed: 'u-4',
    })
    const names = picks.map((p) => p.name)
    expect(names).not.toContain(owned.name)
  })

  it('excludes bottles by name match even when catalogue ids differ', () => {
    const catalogue = [cat({ name: owned.name, dulzor: 5 }), availableScotch]
    const picks = selectRecommendations({
      catalogue,
      journal: [owned],
      wishlist: [],
      impressions: [],
      count: 3,
      now,
      seed: 'u-5',
    })
    expect(picks.map((p) => p.name)).not.toContain(owned.name)
  })

  it('excludes impressions shown within the last 56 days', () => {
    const recent = { catalogue_id: availableScotch.id, action: 'shown', created_at: new Date(now - 10 * DAY).toISOString() }
    const picks = selectRecommendations({
      catalogue: [availableScotch, availableBourbon],
      journal: [],
      wishlist: [],
      impressions: [recent],
      count: 2,
      now,
      seed: 'u-6',
    })
    expect(picks.map((p) => p.catalogue_id)).not.toContain(availableScotch.id)
  })

  it('keeps impressions older than 56 days eligible', () => {
    const old = { catalogue_id: availableScotch.id, action: 'shown', created_at: new Date(now - 60 * DAY).toISOString() }
    const picks = selectRecommendations({
      catalogue: [availableScotch, availableBourbon],
      journal: [],
      wishlist: [],
      impressions: [old],
      count: 2,
      now,
      seed: 'u-7',
    })
    expect(picks.map((p) => p.catalogue_id)).toContain(availableScotch.id)
  })

  it('permanently excludes dismissed_other impressions regardless of age', () => {
    const dismissed = { catalogue_id: availableScotch.id, action: 'dismissed_other', created_at: new Date(now - 200 * DAY).toISOString() }
    const picks = selectRecommendations({
      catalogue: [availableScotch, availableBourbon],
      journal: [],
      wishlist: [],
      impressions: [dismissed],
      count: 2,
      now,
      seed: 'u-8',
    })
    expect(picks.map((p) => p.catalogue_id)).not.toContain(availableScotch.id)
  })

  it('orders picks by candidate score and caps greedy picks per distillery', () => {
    const tasteJournal = [journalEntry({ dulzor: 5, rating: 5, type: 'scotch', price: '€45' })]
    const a = cat({ dulzor: 5, distillery: 'Distillery A', price_band: '€45' })
    const b = cat({ dulzor: 0, distillery: 'Distillery B', price_band: '€45' })
    const c = cat({ dulzor: 5, distillery: 'Distillery A', price_band: '€45', name: 'Same Distillery Dup' })
    const catalogue = [a, b, c]
    const picks = selectRecommendations({
      catalogue,
      journal: tasteJournal,
      wishlist: [],
      impressions: [],
      count: 3,
      now,
      seed: 'u-9',
    })
    // Highest-scoring (matching dulzor, unseen distillery) should be first.
    expect(picks[0].name).toBe(a.name)
    // No duplicate distillery within the greedy picks.
    const distilleries = picks.map((p) => p.distillery)
    expect(new Set(distilleries).size).toBeGreaterThan(1)
  })

  it('fills remaining slots with the best remaining candidates', () => {
    const tasteJournal = [journalEntry({ dulzor: 5, rating: 5, type: 'scotch', price: '€45' })]
    const a = cat({ dulzor: 5, price_band: '€45' })
    const b = cat({ dulzor: 4, price_band: '€45' })
    const c = cat({ dulzor: 3, price_band: '€45' })
    const catalogue = [a, b, c]
    const picks = selectRecommendations({
      catalogue,
      journal: tasteJournal,
      wishlist: [],
      impressions: [],
      count: 3,
      now,
      seed: 'u-10',
    })
    expect(picks.length).toBe(3)
    expect(picks.map((p) => p.name)).toEqual([a.name, b.name, c.name])
  })

  it('only cites flavour-bearing journal entries as reason neighbours', () => {
    const withAttrs = journalEntry({ name: 'Peaty Bomb', dulzor: 0, ahumado: 5, rating: 5 })
    const noAttrs = journalEntry({ name: 'Blank Entry', dulzor: 0, ahumado: 0, cuerpo: 0, frutado: 0, especiado: 0, rating: 5 })
    const catalogue = [cat({ dulzor: 0, ahumado: 5, price_band: '€45' })]
    const picks = selectRecommendations({
      catalogue,
      journal: [withAttrs, noAttrs],
      wishlist: [],
      impressions: [],
      count: 1,
      now,
      seed: 'u-11',
    })
    expect(picks.length).toBe(1)
    expect(picks[0].reason).toContain('Peaty Bomb')
    expect(picks[0].reason).not.toContain('Blank Entry')
  })

  it('picks null-attribute bottles only as a last resort', () => {
    const tasteJournal = [journalEntry({ dulzor: 5, rating: 5, price: '€45' })]
    const good = cat({ dulzor: 5, price_band: '€45' })
    const empty = cat({ dulzor: 0, ahumado: 0, cuerpo: 0, frutado: 0, especiado: 0, price_band: '€45' })
    const picks = selectRecommendations({
      catalogue: [good, empty],
      journal: tasteJournal,
      wishlist: [],
      impressions: [],
      count: 2,
      now,
      seed: 'u-12',
    })
    expect(picks.map((p) => p.name)).toEqual([good.name, empty.name])
    expect(picks[1].name).toBe(empty.name) // null-attr bottle is last
  })

  it('is stable for the same user+week seed', () => {
    const catalogue = [cat({ dulzor: 5, price_band: '€45' }), cat({ dulzor: 3, price_band: '€45' })]
    const a = selectRecommendations({ catalogue, journal: [], wishlist: [], impressions: [], count: 2, now, seed: 'u-stable' })
    const b = selectRecommendations({ catalogue, journal: [], wishlist: [], impressions: [], count: 2, now, seed: 'u-stable' })
    expect(a.map((p) => p.id)).toEqual(b.map((p) => p.id))
  })
})
