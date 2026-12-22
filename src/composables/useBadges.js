import { ref, computed } from 'vue'
import { sb } from '../lib/supabase.js'
import { journal, dramLogs } from './useWhiskies.js'
import { weekStreak } from '../lib/streak.js'
import { storage } from '../lib/storage.js'
import { myFollowers } from './useSubscriptions.js'
import { currentUser } from './useAuth.js'
import { useToast } from './useToast.js'
import { useBadgeToast } from './useBadgeToast.js'
import { useNotifications } from './useNotifications.js'

// ── Continent mapping for passport grouping ───────────────────────────────────

const CONTINENT_MAP = {
  // British Isles
  Scotland: 'British Isles', Ireland: 'British Isles',
  England: 'British Isles', Wales: 'British Isles',
  // Americas
  USA: 'Americas', 'United States': 'Americas', Canada: 'Americas',
  Mexico: 'Americas', 'United States of America': 'Americas',
  // Asia
  Japan: 'Asia', India: 'Asia', Taiwan: 'Asia',
  'South Korea': 'Asia', Korea: 'Asia', China: 'Asia',
  // Europe
  France: 'Europe', Germany: 'Europe', Belgium: 'Europe',
  Netherlands: 'Europe', Sweden: 'Europe', Finland: 'Europe',
  Denmark: 'Europe', Switzerland: 'Europe', Austria: 'Europe',
  Spain: 'Europe', Italy: 'Europe', Norway: 'Europe',
  Iceland: 'Europe', 'Czech Republic': 'Europe', Czechia: 'Europe',
  // Rest of World
  Australia: 'Rest of World', 'New Zealand': 'Rest of World',
  'South Africa': 'Rest of World', Israel: 'Rest of World',
}

const CONTINENT_ORDER = ['British Isles', 'Americas', 'Asia', 'Europe', 'Rest of World']

// ── Badge definitions ─────────────────────────────────────────────────────────

const BADGE_DEFS = [
  {
    id:     'first_dram',
    icon: 'GlassWater',
    name:   'First Dram',
    desc:   'Log your first whisky',
    target: 1,
    progress: (j)    => Math.min(j.length, 1),
    earned:   (j)    => j.length >= 1,
  },
  {
    id:     'tenner',
    icon: 'Hash',
    name:   'The Tenner',
    desc:   '10 whiskies in your journal',
    target: 10,
    progress: (j)    => Math.min(j.length, 10),
    earned:   (j)    => j.length >= 10,
  },
  {
    id:     'century',
    icon: 'Trophy',
    name:   'Century Club',
    desc:   '100 whiskies in your journal',
    target: 100,
    progress: (j)    => Math.min(j.length, 100),
    earned:   (j)    => j.length >= 100,
  },
  {
    id:     'globe_trotter',
    icon: 'Globe',
    name:   'Globe Trotter',
    desc:   'Taste whiskies from 5+ countries',
    target: 5,
    progress: (j)    => Math.min(new Set(j.map(w => w.origin).filter(Boolean)).size, 5),
    earned:   (j)    => new Set(j.map(w => w.origin).filter(Boolean)).size >= 5,
  },
  {
    id:     'peat_freak',
    icon: 'Flame',
    name:   'Peat Freak',
    desc:   '10 whiskies with smokiness rated 4+',
    target: 10,
    progress: (j)    => Math.min(j.filter(w => (w.ahumado ?? 0) >= 4 && (w.rating != null || w.notes)).length, 10),
    earned:   (j)    => j.filter(w => (w.ahumado ?? 0) >= 4 && (w.rating != null || w.notes)).length >= 10,
  },
  {
    id:     'the_critic',
    icon: 'Star',
    name:   'The Critic',
    desc:   'Rate 50 whiskies',
    target: 50,
    progress: (j, f, ctx) => Math.min(Math.max(ctx?.distinctRated ?? 0, j.filter(w => w.rating != null).length), 50),
    earned:   (j, f, ctx) => Math.max(ctx?.distinctRated ?? 0, j.filter(w => w.rating != null).length) >= 50,
  },
  {
    id:     'flavor_arch',
    icon: 'FlaskConical',
    name:   'Flavor Archaeologist',
    desc:   'Complete all 5 flavor attributes on 20 entries',
    target: 20,
    progress: (j)    => Math.min(j.filter(w =>
      (w.dulzor ?? 0) > 0 && (w.ahumado ?? 0) > 0 && (w.cuerpo ?? 0) > 0 &&
      (w.frutado ?? 0) > 0 && (w.especiado ?? 0) > 0 && (w.rating != null || w.notes)
    ).length, 20),
    earned:   (j)    => j.filter(w =>
      (w.dulzor ?? 0) > 0 && (w.ahumado ?? 0) > 0 && (w.cuerpo ?? 0) > 0 &&
      (w.frutado ?? 0) > 0 && (w.especiado ?? 0) > 0 && (w.rating != null || w.notes)
    ).length >= 20,
  },
  {
    id:     'social_butterfly',
    icon: 'Users',
    name:   'Social Butterfly',
    desc:   '5 people follow your journal',
    target: 5,
    progress: (j, f) => Math.min(f.length, 5),
    earned:   (j, f) => f.length >= 5,
  },
  { id: 'entries_25', icon: 'Hash', name: 'Quarter Century', desc: '25 whiskies in your journal', target: 25,
    progress: (j) => Math.min(j.length, 25), earned: (j) => j.length >= 25 },
  { id: 'entries_50', icon: 'Hash', name: 'Half Century', desc: '50 whiskies in your journal', target: 50,
    progress: (j) => Math.min(j.length, 50), earned: (j) => j.length >= 50 },
  { id: 'first_photo', icon: 'GlassWater', name: 'Say Cheese', desc: 'Add a photo of your own bottle', target: 1,
    progress: (j) => Math.min(j.filter(w => w.photo_url && !w.catalogue_id).length, 1),
    earned: (j) => j.some(w => w.photo_url && !w.catalogue_id) },
  { id: 'repeat_taster', icon: 'GlassWater', name: 'Second Pour', desc: 'Log 3 drams of the same whisky', target: 3,
    progress: (j, f, ctx) => Math.min(ctx?.maxRepeats ?? 0, 3), earned: (j, f, ctx) => (ctx?.maxRepeats ?? 0) >= 3 },
  { id: 'well_roamed', icon: 'Globe', name: 'Well Roamed', desc: 'Try whiskies from 4 different styles', target: 4,
    progress: (j) => Math.min(new Set(j.map(w => w.type).filter(Boolean)).size, 4),
    earned: (j) => new Set(j.map(w => w.type).filter(Boolean)).size >= 4 },
  { id: 'streak_4', icon: 'Flame', name: 'Four in a Row', desc: 'Log a dram 4 weeks in a row', target: 4,
    progress: (j, f, ctx) => Math.min(ctx?.streakWeeks ?? 0, 4), earned: (j, f, ctx) => (ctx?.streakWeeks ?? 0) >= 4 },
  { id: 'streak_12', icon: 'Flame', name: 'Seasoned', desc: 'Log a dram 12 weeks in a row', target: 12,
    progress: (j, f, ctx) => Math.min(ctx?.streakWeeks ?? 0, 12), earned: (j, f, ctx) => (ctx?.streakWeeks ?? 0) >= 12 },
  { id: 'streak_26', icon: 'Flame', name: 'Half-Year Habit', desc: 'Log a dram 26 weeks in a row', target: 26,
    progress: (j, f, ctx) => Math.min(ctx?.streakWeeks ?? 0, 26), earned: (j, f, ctx) => (ctx?.streakWeeks ?? 0) >= 26 },
  { id: 'first_share', icon: 'Users', name: 'First Share', desc: 'Share a dram with a friend', target: 1,
    progress: (j, f, ctx) => Math.min(ctx?.shareCount ?? 0, 1), earned: (j, f, ctx) => (ctx?.shareCount ?? 0) >= 1 },
]

// ── Module-level state (persisted badge IDs from DB) ──────────────────────────

const earnedInDB = ref(new Set())

// ── Load already-earned badges from Supabase ──────────────────────────────────

export async function loadEarnedBadges() {
  if (!currentUser.value) return
  const { data, error } = await sb
    .from('user_badges')
    .select('badge_id')
    .eq('user_id', currentUser.value.id)
  if (error) { console.error('loadEarnedBadges failed:', error.message); return }
  if (data) earnedInDB.value = new Set(data.map(r => r.badge_id))
}

// ── Check for newly unlocked badges and persist them ─────────────────────────
// Call this after any mutation that could unlock a badge.

/** Signals progress can use beyond (journal, followers). */
export function badgeContext(j = journal.value) {
  const logs = dramLogs.value || []
  const perWhisky = {}
  const ratedWhiskies = new Set()
  for (const l of logs) {
    if (!l.whisky_id) continue
    perWhisky[l.whisky_id] = (perWhisky[l.whisky_id] || 0) + 1
    if (l.rating != null) ratedWhiskies.add(l.whisky_id)
  }
  const monthStart = new Date()
  monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0)
  const monthLogs = logs.filter((l) => new Date(l.tasted_at) >= monthStart)
  const monthEntries = j.filter((w) => new Date(w.date || w.created_at) >= monthStart)
  const priorCountries = new Set(
    j.filter((w) => new Date(w.date || w.created_at) < monthStart).map((w) => w.origin).filter(Boolean),
  )
  return {
    streakWeeks: weekStreak(logs.map((l) => l.tasted_at)).weeks,
    distinctRated: ratedWhiskies.size,
    maxRepeats: Math.max(0, ...Object.values(perWhisky)),
    shareCount: parseInt(storage.get('dj_share_count') || '0', 10) || 0,
    monthNewCountries: new Set(monthEntries.map((w) => w.origin).filter((c) => c && !priorCountries.has(c))).size,
    monthPeaty: monthLogs.length + monthEntries.filter((w) => (w.ahumado ?? 0) >= 4).length,
    monthLogs: monthLogs.length,
  }
}

export async function checkBadges() {
  if (!currentUser.value) return
  const { toast } = useToast()
  const { badgeToast } = useBadgeToast()
  const { notify } = useNotifications()
  const j = journal.value
  const f = myFollowers.value
  const ctx = badgeContext(j)

  for (const def of BADGE_DEFS) {
    if (earnedInDB.value.has(def.id)) continue  // already earned
    if (!def.earned(j, f, ctx)) continue             // not yet earned

    // Optimistically mark earned to prevent duplicate triggers
    earnedInDB.value = new Set([...earnedInDB.value, def.id])

    // Persist to DB
    const { error } = await sb.from('user_badges').insert({
      user_id:  currentUser.value.id,
      badge_id: def.id,
    })
    if (error) {
      // Roll back optimistic update on failure (e.g. unique constraint race)
      if (error.code !== '23505') {
        earnedInDB.value.delete(def.id)
        continue
      }
    }

    // In-app badge celebration toast…
    badgeToast(def.icon, def.name, def.desc, def.id)
    // …and a persistent entry, because a 4-second toast is easy to miss.
    // No e-mail: the celebration already happened here.
    await notify({
      type:     'badge',
      userId:   currentUser.value.id,
      objectId: def.id,
      payload:  { badge_id: def.id, badge_name: def.name, badge_desc: def.desc, icon: def.icon },
    })
  }
}

// ── Composable for StatsPanel ─────────────────────────────────────────────────

export function useBadges() {
  const ctx = computed(() => badgeContext(journal.value))
  const badges = computed(() => {
    const j = journal.value
    const f = myFollowers.value
    const c = ctx.value
    return BADGE_DEFS.map(def => ({
      id:      def.id,
      icon:    def.icon,
      name:    def.name,
      desc:    def.desc,
      target:  def.target,
      current: def.progress(j, f, c),
      earned:  earnedInDB.value.has(def.id),
    }))
  })

  const quest = computed(() => {
    const kinds = [
      { id: 'questNewCountry', target: 2, current: ctx.value.monthNewCountries },
      { id: 'questPeaty', target: 3, current: ctx.value.monthPeaty },
      { id: 'questLogThree', target: 3, current: ctx.value.monthLogs },
    ]
    const k = kinds[new Date().getMonth() % kinds.length]
    return { ...k, current: Math.min(k.current, k.target), done: k.current >= k.target }
  })

  const earnedCount = computed(() => badges.value.filter(b => b.earned).length)

  const passport = computed(() => {
    const counts = {}
    for (const w of journal.value) {
      const country = w.origin?.trim()
      if (country) counts[country] = (counts[country] || 0) + 1
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([country, count]) => ({ country, count }))
  })

  const flavorProfile = computed(() => {
    const entries = journal.value.filter(w =>
      (w.dulzor ?? 0) > 0 && (w.ahumado ?? 0) > 0 && (w.cuerpo ?? 0) > 0 &&
      (w.frutado ?? 0) > 0 && (w.especiado ?? 0) > 0
    )
    if (entries.length < 3) return null
    const avg = key => entries.reduce((s, w) => s + (w[key] ?? 0), 0) / entries.length
    return {
      dulzor:    avg('dulzor'),
      ahumado:   avg('ahumado'),
      cuerpo:    avg('cuerpo'),
      frutado:   avg('frutado'),
      especiado: avg('especiado'),
      count:     entries.length,
    }
  })

  const continentPassport = computed(() => {
    const byContinent = {}
    for (const p of passport.value) {
      const continent = CONTINENT_MAP[p.country] || 'Rest of World'
      if (!byContinent[continent]) byContinent[continent] = []
      byContinent[continent].push(p)
    }
    return CONTINENT_ORDER
      .filter(c => byContinent[c])
      .map(c => ({ continent: c, countries: byContinent[c] }))
  })

  return { badges, earnedCount, passport, flavorProfile, continentPassport, quest }
}
