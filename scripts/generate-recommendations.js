/**
 * generate-recommendations.js
 *
 * Daily GitHub Actions job (run daily so each user is processed on their
 * local Monday). For each eligible user:
 *   1. Deterministic taste-vector scoring over the full catalogue
 *      (scripts/lib/recommendations.js) — no LLM ranking, catalogue fields
 *      always come from DB rows.
 *   2. Excludes owned/wishlist bottles and anything shown in the last
 *      8 weeks (rec_impressions), so picks don't repeat.
 *   3. Upserts `recommendations` and, on the user's local Monday, sends
 *      the combined weekly e-mail (recommendations + follower activity).
 *
 * Required env: SUPABASE_URL, SUPABASE_SERVICE_KEY, RESEND_API_KEY, EMAIL_FROM
 */

import { createClient } from '@supabase/supabase-js'
import { sendWeeklyEmail } from './send-recommendations-email.js'
import { wantsEmail, recordSend, sentToday, isSuppressed, isLocalMorning } from './lib/email-prefs.js'
import { selectRecommendations } from './lib/recommendations.js'
import { computeTasteMatches, displayNameFor, tasteOptInEligible } from './lib/taste-matches.js'

const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY
const SEND_EMAILS = process.env.SEND_EMAILS !== 'false'

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false },
})

/** ISO week key (e.g. "2026-W31") — weekly e-mail dedupe guard. */
function isoWeek(date) {
  const src = new Date(date)
  const d = new Date(Date.UTC(src.getUTCFullYear(), src.getUTCMonth(), src.getUTCDate()))
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7)
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

/** True when it is Monday in the user's timezone (fallback: UTC). */
function isLocalMonday(timezone) {
  try {
    const wd = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: timezone || 'UTC' }).format(new Date())
    return wd === 'Mon'
  } catch { return new Date().getUTCDay() === 1 }
}

/**
 * Stable 0–99 bucket per user for experiments: 5% weekly holdout (never
 * mailed, still gets in-app picks) and a 50/50 subject A/B. Deterministic so
 * the groups can be reconstructed later from user ids.
 */
function weeklyBucket(userId) {
  let h = 2166136261
  for (const ch of String(userId)) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h % 100
}

async function fetchAllUsers() {
  const all = []
  let page = 1
  while (true) {
    const { data: { users }, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error(`Failed to fetch users: ${error.message}`)
    if (!users?.length) break
    all.push(...users)
    if (users.length < 1000) break
    page++
  }
  return all
}

async function fetchFollowerActivity(userId) {
  const { data: subs, error: subsError } = await sb
    .from('subscriptions')
    .select('following_id')
    .eq('follower_id', userId)
    .eq('status', 'accepted')
  if (subsError || !subs?.length) return []
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const { data: activity, error: actError } = await sb
    .from('activity_feed')
    .select('*')
    .in('user_id', subs.map((s) => s.following_id))
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(20)
  if (actError) return []
  return activity || []
}

async function fetchFollowingIds(userId) {
  const { data } = await sb.from('subscriptions').select('following_id')
    .eq('follower_id', userId).eq('status', 'accepted')
  return new Set((data || []).map(s => s.following_id))
}

async function fetchDismissalsByUser() {
  const map = {}
  try {
    const { data, error } = await sb.from('taste_match_dismissals').select('user_id, candidate_id')
    if (error) return map
    for (const row of data || []) (map[row.user_id] ??= new Set()).add(row.candidate_id)
  } catch { /* migration pending — digest simply shows those people again */ }
  return map
}

async function main() {
  console.log('[recommendations] Starting deterministic scoring run...')
  const allUsers = await fetchAllUsers()
  const thisWeek = isoWeek(new Date())

  const { data: allWhiskies, error: whiskiesError } = await sb
    .from('whiskies')
    .select('*')
    .order('created_at', { ascending: true })
  if (whiskiesError) throw new Error(`Failed to fetch whiskies: ${whiskiesError.message}`)

  const byUser = {}
  for (const w of allWhiskies) {
    if (!byUser[w.user_id]) byUser[w.user_id] = { journal: [], wishlist: [] }
    if (w.list === 'wishlist') byUser[w.user_id].wishlist.push(w)
    else if (w.list !== 'trash') byUser[w.user_id].journal.push(w)
  }

  const { data: catalogue, error: catalogueError } = await sb
    .from('catalogue')
    .select('id, name, distillery, type, country, region, photo_url, price_band, age, abv, dulzor, ahumado, cuerpo, frutado, especiado')
    .order('name', { ascending: true })
  if (catalogueError) throw new Error(`Failed to fetch catalogue: ${catalogueError.message}`)
  const catalogueList = catalogue || []

  // Impressions: recently shown (56d) + dismissed forever, per user.
  const dismissalsByUser = await fetchDismissalsByUser()
  const impressionsByUser = {}
  const since56 = new Date(Date.now() - 56 * 86_400_000).toISOString()
  const { data: impressions } = await sb
    .from('rec_impressions')
    .select('user_id, catalogue_id, action, created_at')
    .or(`created_at.gte.${since56},action.like.dismissed_%`)
  for (const imp of impressions || []) {
    ;(impressionsByUser[imp.user_id] ??= []).push(imp)
  }

  let processed = 0, errors = 0, skipped = 0

  for (const user of allUsers) {
    const userId = user.id
    const { journal = [], wishlist = [] } = byUser[userId] || {}
    const locale = user.user_metadata?.locale || 'en'
    const timezone = user.user_metadata?.timezone || 'UTC'
    const wantsWeekly = wantsEmail(user, 'weekly')

    try {
      const { data: existingRow } = await sb
        .from('recommendations')
        .select('sent_week, generated_at')
        .eq('user_id', userId)
        .maybeSingle()

      // Weekly e-mail dedupe (only marked once actually sent).
      if (existingRow?.sent_week === thisWeek) { skipped++; continue }

      const generatedAgoMs = existingRow?.generated_at ? Date.now() - new Date(existingRow.generated_at).getTime() : Infinity
      // "Monday" alone is not enough: the workflow runs several times a day so
      // the mail lands in the user's local morning window, not at 2 a.m.
      const localMonday = isLocalMonday(timezone) && isLocalMorning(timezone)
      const eligible = localMonday || !existingRow || generatedAgoMs > 7 * 86_400_000
      if (!eligible) { skipped++; continue }

      const enriched = selectRecommendations({
        catalogue: catalogueList,
        journal,
        wishlist,
        impressions: impressionsByUser[userId] || [],
        locale,
        seed: `${userId}-${thisWeek}`,
      })
      const generatedAt = new Date().toISOString()

      const { error: upsertError } = await sb
        .from('recommendations')
        .upsert({ user_id: userId, payload: enriched, generated_at: generatedAt }, { onConflict: 'user_id' })
      if (upsertError) throw new Error(`Supabase upsert failed: ${upsertError.message}`)

      const bucket         = weeklyBucket(userId)
      const weeklyHoldout  = bucket < 5                          // 5% control: no weekly mail
      const subjectVariant = bucket % 2 === 0 ? 'named' : 'question'
      let emailSent  = false
      let weekSettled = false
      if (SEND_EMAILS && user.email && localMonday) {
        if (weeklyHoldout) {
          weekSettled = true
          console.log(`   · weekly holdout for ${userId.slice(0, 8)}… (picks saved, no mail)`)
        } else if (!wantsWeekly) {
          console.log(`   · weekly e-mail switched off for ${userId.slice(0, 8)}… — app picks saved only`)
        } else if (await isSuppressed(sb, user.email)) {
          console.log(`   · suppressed address (bounced/complained) for ${userId.slice(0, 8)}…`)
        } else if (await sentToday(sb, user.email)) {
          console.log(`   · already mailed today, weekly deferred for ${userId.slice(0, 8)}…`)
        } else {
          const followerActivity = await fetchFollowerActivity(userId)
          if (followerActivity.length > 0) {
            const actNames = [...new Set(followerActivity.map((a) => a.whisky_name).filter(Boolean))]
            const { data: catRows } = await sb
              .from('catalogue')
              .select('name, photo_url, dulzor, ahumado, cuerpo, frutado, especiado')
              .in('name', actNames)
            const catMap = {}
            for (const c of catRows || []) catMap[c.name] = c
            for (const a of followerActivity) {
              const c = catMap[a.whisky_name]
              if (c) {
                a.photo_url = c.photo_url ?? null
                a.dulzor = c.dulzor ?? null; a.ahumado = c.ahumado ?? null
                a.cuerpo = c.cuerpo ?? null; a.frutado = c.frutado ?? null; a.especiado = c.especiado ?? null
              }
            }
          }
          const authorIds = [...new Set(followerActivity.map((a) => a.user_id))]
          const authorEmailMap = {}
          if (authorIds.length) {
            for (const u of allUsers) if (authorIds.includes(u.id)) authorEmailMap[u.id] = displayNameFor(u)
          }
          // Taste twins for the digest: new palates only (skip people already
          // followed and anyone this user dismissed in the app).
          let tasteMatches = []
          let tasteOptIn = false
          try {
            const excludeIds = await fetchFollowingIds(userId)
            for (const id of dismissalsByUser[userId] || []) excludeIds.add(id)
            tasteMatches = computeTasteMatches({ user, users: allUsers, byUser, excludeIds, limit: 3 })
            tasteOptIn = tasteOptInEligible(user, byUser[userId] || {})
          } catch { /* digest stays recommendations + activity */ }
          try {
            await sendWeeklyEmail(user.email, enriched, followerActivity, authorEmailMap, generatedAt, locale, subjectVariant, tasteMatches, tasteOptIn)
            emailSent = true
            await recordSend(sb, user.email, `weekly_${subjectVariant}`, userId)
            console.log(`     ✉ Weekly e-mail sent to ${user.email} (${subjectVariant})`)
          } catch (emailErr) {
            console.error(`     ⚠ E-mail failed for ${user.email}: ${emailErr.message}`)
          }
        }
      }

      if (emailSent || weekSettled) {
        await sb.from('recommendations').update({ sent_week: thisWeek }).eq('user_id', userId)
      }
      processed++
    } catch (err) {
      console.error(`     ✗ Error (${userId.slice(0, 8)}…): ${err.message}`)
      errors++
    }
  }

  console.log(`\n✓ Done — ${processed} processed, ${skipped} skipped, ${errors} errors`)

  if (SEND_EMAILS) {
    const cutoff = new Date()
    cutoff.setMonth(cutoff.getMonth() - 3)
    const { error: cleanupError } = await sb
      .from('activity_feed')
      .delete()
      .lt('created_at', cutoff.toISOString())
    if (cleanupError) console.warn(`[cleanup] activity_feed failed: ${cleanupError.message}`)
  }
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href
if (isMain) main().catch((err) => { console.error('Fatal error:', err); process.exit(1) })
