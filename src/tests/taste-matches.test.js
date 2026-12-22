import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  discoveryModeFromMetadata, displayNameFromEmail, flavourProfileFor,
  tasteEvidence, isMilestone, matchKind, matchReasons, flavourSplits, topAttributes,
} from '../lib/tasteMatches.js'
import { computeTasteMatches, tasteOptInEligible, discoveryMode as scriptDiscoveryMode } from '../../scripts/lib/taste-matches.js'
import { buildEmailHtml, buildEmailText } from '../../scripts/send-recommendations-email.js'
import en from '../locales/en.js'
import es from '../locales/es.js'

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')

const bottle = (over = {}) => ({
  list: 'journal', rating: 5, catalogue_id: null, name: 'X', distillery: 'Ardbeg',
  origin: 'Scotland', dulzor: 1, ahumado: 5, cuerpo: 4, frutado: 1, especiado: 2, ...over,
})

describe('discovery modes', () => {
  it('defaults to private and honours explicit modes', () => {
    expect(discoveryModeFromMetadata({})).toBe('private')
    expect(discoveryModeFromMetadata({ taste_discovery: 'matches' })).toBe('matches')
    expect(discoveryModeFromMetadata({ taste_discovery: 'public' })).toBe('public')
  })
  it('treats the legacy public_profile flag as public', () => {
    expect(discoveryModeFromMetadata({ public_profile: true })).toBe('public')
    expect(discoveryModeFromMetadata({ public_profile: 'true' })).toBe('public')
  })
  it('an explicit private mode wins over a stale legacy flag', () => {
    expect(discoveryModeFromMetadata({ taste_discovery: 'private', public_profile: true })).toBe('private')
  })
  it('script-side discovery agrees with the app', () => {
    expect(scriptDiscoveryMode({ public_profile: 'true' })).toBe('public')
    expect(scriptDiscoveryMode({})).toBe('private')
  })
  it('display names never include the domain', () => {
    expect(displayNameFromEmail('marta_garcia@example.com')).toBe('Marta Garcia')
    expect(displayNameFromEmail('')).toBe('Dram friend')
  })
})

describe('flavour evidence', () => {
  it('averages scored attributes and counts complete profiles', () => {
    const p = flavourProfileFor([
      bottle({ ahumado: 5 }),
      bottle({ ahumado: 3, dulzor: 0 }),
      bottle({ list: 'wishlist' }),
    ])
    expect(p.ahumado).toBe(4)
    expect(p.count).toBe(1)
    expect(p.scoredCount).toBe(2)
  })
  it('evidence needs 5 ratings or 3 complete flavour profiles', () => {
    const ratedOnly = (n) => Array.from({ length: n }, () => bottle({ dulzor: 0, ahumado: 0, cuerpo: 0, frutado: 0, especiado: 0 }))
    expect(tasteEvidence(ratedOnly(4)).enough).toBe(false)
    expect(tasteEvidence(ratedOnly(5)).enough).toBe(true)
    expect(isMilestone(tasteEvidence([bottle(), bottle(), bottle()]))).toBe(true)
    expect(isMilestone(tasteEvidence([bottle()]))).toBe(false)
  })
})

describe('match presentation', () => {
  const match = {
    kind: 'twin', score: 91, common_rated_count: 7, avg_rating_diff: 0.4,
    shared_loved_names: ['Ardbeg Uigeadail'], shared_distilleries: ['Ardbeg'],
    shared_wishlist_count: 2,
    flavour_profile: { dulzor: 1, ahumado: 5, cuerpo: 4, frutado: 1, especiado: 2 },
  }
  it('uses kind bands, never a bare percentage', () => {
    expect(matchKind({ score: 95 })).toBe('twin')
    expect(matchKind({ score: 65 })).toBe('kindred')
    expect(matchKind({ score: 10 })).toBe('explorer')
    expect(matchKind(match)).toBe('twin')
    expect(matchReasons(match, en).join(' ')).not.toMatch(/%/)
  })
  it('builds localised reasons in both languages', () => {
    expect(matchReasons(match, en)[0]).toContain('Ardbeg Uigeadail')
    expect(matchReasons(match, es)[0]).toContain('Ardbeg Uigeadail')
    expect(matchReasons(match, en).length).toBeGreaterThanOrEqual(3)
  })
  it('finds top attributes and flavour splits', () => {
    expect(topAttributes(match.flavour_profile)).toEqual(['ahumado', 'cuerpo'])
    const mine = { dulzor: 5, ahumado: 0, cuerpo: 0, frutado: 0, especiado: 0 }
    expect(flavourSplits(mine, match.flavour_profile)).toContain('dulzor')
  })
})

describe('weekly-email matcher (scripts/lib/taste-matches.js)', () => {
  const me = { id: 'me', email: 'me@example.com', user_metadata: { taste_discovery: 'matches' } }
  const twin = { id: 'twin', email: 'marta@example.com', user_metadata: { taste_discovery: 'public', display_name: 'Marta' } }
  const stranger = { id: 'str', email: 'sam@example.com', user_metadata: { taste_discovery: 'public' } }
  const privateUser = { id: 'priv', email: 'pat@example.com', user_metadata: {} }

  const byUser = {
    me: {
      journal: [
        bottle({ name: 'A', rating: 5 }), bottle({ name: 'B', rating: 4 }),
        bottle({ name: 'C', rating: 5 }), bottle({ name: 'D', rating: 2 }),
      ],
      wishlist: [bottle({ name: 'W1', list: 'wishlist', rating: 0 })],
    },
    twin: {
      journal: [
        bottle({ name: 'A', rating: 5 }), bottle({ name: 'B', rating: 4 }),
        bottle({ name: 'C', rating: 4 }), bottle({ name: 'E', rating: 5 }),
      ],
      wishlist: [bottle({ name: 'W1', list: 'wishlist', rating: 0 })],
    },
    str: { journal: [bottle({ name: 'Z', rating: 1, distillery: 'Other' })], wishlist: [] },
    priv: {
      journal: [bottle({ name: 'A', rating: 5 }), bottle({ name: 'B', rating: 5 }), bottle({ name: 'C', rating: 5 })],
      wishlist: [],
    },
  }

  it('returns the twin with shared loves, hides private users and exclusions', () => {
    const matches = computeTasteMatches({ user: me, users: [me, twin, stranger, privateUser], byUser })
    expect(matches.map(m => m.user_id)).toEqual(['twin'])
    expect(matches[0].display_name).toBe('Marta')
    expect(matches[0].shared_loved_names).toEqual(expect.arrayContaining(['A', 'B']))
    expect(matches[0].shared_wishlist_count).toBe(1)
    expect(['twin', 'kindred']).toContain(matches[0].kind)

    const excluding = computeTasteMatches({ user: me, users: [twin], byUser, excludeIds: new Set(['twin']) })
    expect(excluding).toEqual([])
  })

  it('a private recipient gets no email matches', () => {
    const privMe = { ...me, user_metadata: {} }
    expect(computeTasteMatches({ user: privMe, users: [twin], byUser })).toEqual([])
  })

  it('private users with enough evidence are eligible for the opt-in promo', () => {
    const privMe = { ...me, user_metadata: {} }
    expect(tasteOptInEligible(privMe, { journal: [bottle(), bottle(), bottle(), bottle(), bottle()] })).toBe(true)
    expect(tasteOptInEligible(privMe, { journal: [bottle(), bottle()] })).toBe(false)
    // Already discoverable, or legacy public flag, never gets the opt-in promo.
    expect(tasteOptInEligible(me, { journal: [bottle(), bottle(), bottle(), bottle(), bottle()] })).toBe(false)
    expect(tasteOptInEligible({ ...me, user_metadata: { public_profile: true } }, { journal: [bottle(), bottle(), bottle(), bottle(), bottle()] })).toBe(false)
    // Three fully-profiled entries also count as evidence.
    expect(tasteOptInEligible(privMe, { journal: [bottle(), bottle(), bottle()] })).toBe(true)
  })
})

describe('weekly email twins section', () => {
  const match = {
    user_id: 'twin', display_name: 'Marta', kind: 'twin', score: 90,
    common_rated_count: 6, shared_loved_names: ['Ardbeg Uigeadail'],
    shared_wishlist_count: 1, shared_distilleries: ['Ardbeg'],
  }
  const recs = [{ name: 'Talisker 10', distillery: 'Talisker', type: 'scotch', dulzor: 2, ahumado: 3, cuerpo: 3, frutado: 2, especiado: 3 }]

  it('renders twins in HTML and text, and omits the section when empty', () => {
    const html = buildEmailHtml(recs, [], {}, new Date().toISOString(), [match])
    expect(html).toContain('Marta')
    expect(html).toContain('Ardbeg Uigeadail')
    expect(html).toContain('open=friends')
    const text = buildEmailText(recs, [], {}, new Date().toISOString(), [match])
    expect(text).toContain('TASTE TWINS THIS WEEK')
    expect(text).toContain('Marta')

    const emptyHtml = buildEmailHtml(recs, [], {}, new Date().toISOString(), [])
    expect(emptyHtml).not.toContain('Taste twins this week')
    expect(buildEmailText(recs, [], {}, new Date().toISOString(), [])).not.toContain('TASTE TWINS')
  })

  it('promotes the opt-in for eligible private users and otherwise stays quiet', () => {
    const iso = new Date().toISOString()
    const html = buildEmailHtml(recs, [], {}, iso, [], true)
    expect(html).toContain('Your Taste Twins are waiting')
    expect(html).toContain('Turn on palate discovery')
    expect(html).toContain('open=friends')
    const text = buildEmailText(recs, [], {}, iso, [], true)
    expect(text).toContain('YOUR TASTE TWINS ARE WAITING')
    expect(text).toContain('Turn on palate discovery')

    // Not eligible (or already discoverable): no opt-in promo in the digest.
    expect(buildEmailHtml(recs, [], {}, iso, [], false)).not.toContain('Your Taste Twins are waiting')
    expect(buildEmailText(recs, [], {}, iso, [], false)).not.toContain('YOUR TASTE TWINS ARE WAITING')
  })
})

describe('wiring guards', () => {
  it('the migration defines the opt-in aggregates-only RPCs', () => {
    const sql = read('supabase/migrations/20261223_taste_twins.sql')
    for (const fn of ['get_taste_matches', 'get_taste_palate', 'get_bottle_kindred', 'dismiss_taste_match']) {
      expect(sql).toContain(fn)
    }
    expect(sql).not.toMatch(/SELECT[^;]*\bnotes\b[^;]*FROM public\.whiskies/)
    expect(sql).toContain("taste_discovery")
  })

  it('follow-by-id carries taste context into the notification queue', () => {
    const src = read('src/composables/useSubscriptions.js')
    expect(src).toContain('requestFollowById')
    expect(src).toContain('shared_loved_names')
    const job = read('scripts/process-notifications.js')
    expect(job).toContain('followReqMatchLine')
    expect(job).toContain('appLink(\'inbox\')')
  })

  it('promotion hooks are wired into the engagement flow', () => {
    const app = read('src/views/AppView.vue')
    expect(app).toContain('showTasteNudge')
    expect(app).toContain('dj_taste_nudge_dismissed')
    expect(app).toContain("window.addEventListener('dj:open-friends'")
    expect(app).toContain('dismissTasteNudge')
    const bottle = read('src/components/BottleKindred.vue')
    expect(bottle).toContain("discoveryMode === 'private'")
    expect(bottle).toContain('tasteBottleOptInJournal')
    expect(bottle).toContain("'dj:open-friends'")
    const reveal = read('src/components/TasteTwinReveal.vue')
    expect(reveal).toContain('isPrivate')
    expect(reveal).toContain('t.tasteEnableDiscovery')
    const stats = read('src/components/StatsPanel.vue')
    expect(stats).toContain('t.tasteEnableDiscovery')
    const job = read('scripts/generate-recommendations.js')
    expect(job).toContain('tasteOptInEligible')
    expect(job).toContain('subjectVariant, tasteMatches, tasteOptIn')
    const mail = read('scripts/send-recommendations-email.js')
    expect(mail).toContain('twinsOptInSectionHtml')
    expect(mail).toContain('tasteOptIn')
  })

  it('every new locale key exists in English and Spanish', () => {
    const keys = [
      'tasteTwinsTitle', 'tasteTwin', 'tasteKindred', 'tastePreviewPalate', 'tasteFollow',
      'tasteReasonLoved', 'tasteDiscoveryTitle', 'tasteEnableDiscovery', 'tasteMilestoneTitle',
      'tasteAlsoLovedBy', 'followRequestTitle', 'tasteWeeklyNew',
      'tasteNudgeTitle', 'tasteNudgeText', 'tasteBottleOptInJournal', 'tasteBottleOptInWishlist',
    ]
    for (const k of keys) {
      expect(en[k], `en.${k}`).toBeTruthy()
      expect(es[k], `es.${k}`).toBeTruthy()
    }
  })
})
