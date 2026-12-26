import { ref } from 'vue'
import { sb } from '../lib/supabase.js'
import { myFollowing, useSubscriptions } from './useSubscriptions.js'
import { currentUser } from './useAuth.js'
import { FEED_ACTIVITY_TYPES, buildSocialItems, feedCutoffIso } from '../lib/feedMerge.js'
import { displayNameFromEmail } from '../lib/tasteMatches.js'

export const feedItems    = ref([])
export const feedLoading  = ref(false)
export const feedError    = ref(false)
// True when one feed source failed but the rest loaded: the list is shown
// with a visible warning instead of looking complete.
export const feedPartialError = ref(false)
export const displayNames = ref(new Map()) // userId → display name

export function useFeed() {

  async function loadFeed() {
    if (!currentUser.value) return

    feedLoading.value = true
    feedError.value = false
    feedPartialError.value = false
    try {
      // Always refresh the social graph before reading it: the feed used to be
      // read before follows finished loading (and the import it used did not exist).
      try {
        await useSubscriptions().loadSubscriptions()
      } catch (e) {
        console.error('useFeed subscriptions error:', e?.message)
      }
      const following = myFollowing.value

      // ── Social activity (from followed users) ──────────────────────────────
      let socialItems = []
      if (following.length > 0) {
        const followingIds = following.map(s => s.following_id)

       // Build display name map from subscription emails (available without an extra query)
       const nameMap = new Map()
       for (const s of following) {
         const email = s.following_email || ''
         nameMap.set(s.following_id, displayNameFromEmail(email))
       }
       displayNames.value = nameMap
       // Prefer the name people chose; the email-derived one is the fallback.
       Promise.resolve(sb.rpc?.('get_display_names', { p_ids: [...nameMap.keys()] }))
         .then(res => {
           const chosen = Object.entries(res?.data || {}).filter(([, name]) => name)
           if (chosen.length) displayNames.value = new Map([...displayNames.value, ...chosen])
         })
         .catch(() => {})

       // ── Activity: tastings (dram_logs) + ratings / wishlist adds (activity_feed)
       // Only the last month is fetched so old logs don't crowd out recent ones
       // (and so the feed never surfaces stale/backfilled activity).
       const cutoffIso = feedCutoffIso()
       const [dramRes, activityRes] = await Promise.all([
         sb.from('dram_logs')
           .select('id, user_id, whisky_id, whisky_name, whisky_distillery, rating, notes, tasted_at, created_at')
           .in('user_id', followingIds)
           .gte('tasted_at', cutoffIso)
           .order('tasted_at', { ascending: false })
           .limit(200),
         sb.from('activity_feed')
           .select('id, user_id, whisky_id, type, whisky_name, whisky_distillery, rating, notes, created_at')
           .in('user_id', followingIds)
           .in('type', FEED_ACTIVITY_TYPES)
           .gte('created_at', cutoffIso)
           .order('created_at', { ascending: false })
           .limit(200),
       ])

       if (dramRes.error) throw dramRes.error
       if (activityRes.error) {
         console.warn('[feed] activity error:', activityRes.error.message)
         feedPartialError.value = true
       }

       socialItems = buildSocialItems({
         dramLogs: dramRes.data || [],
         activity: activityRes.data || [],
       })

        // Batch-fetch photos from catalogue directly by name+distillery.
        // (whiskies table is RLS-protected — we cannot read other users' rows.)
        const needPhoto = socialItems.filter(i => i.whisky_name)
        const photoMap = new Map() // whisky_name → photo_url
        if (needPhoto.length > 0) {
          const names = [...new Set(needPhoto.map(i => i.whisky_name))]
          const { data: cData, error: cError } = await sb
            .from('catalogue')
            .select('name, photo_url, nose, palate, dulzor, ahumado, cuerpo, frutado, especiado')
            .in('name', names)
          if (cError) { console.warn('[feed] catalogue lookup failed:', cError.message); feedPartialError.value = true }
          for (const c of (cData || [])) {
            photoMap.set(c.name, {
              photo_url: c.photo_url || null,
              nose:      c.nose      || null,
              palate:    c.palate    || null,
              dulzor:    c.dulzor    ?? null,
              ahumado:   c.ahumado   ?? null,
              cuerpo:    c.cuerpo    ?? null,
              frutado:   c.frutado   ?? null,
              especiado: c.especiado ?? null,
            })
          }
        }

        socialItems = socialItems.map(item => {
          const cat = photoMap.get(item.whisky_name)
          return {
            ...item,
            photo_url: cat?.photo_url ?? null,
            nose:      cat?.nose      ?? null,
            palate:    cat?.palate    ?? null,
            dulzor:    cat?.dulzor    ?? null,
            ahumado:   cat?.ahumado   ?? null,
            cuerpo:    cat?.cuerpo    ?? null,
            frutado:   cat?.frutado   ?? null,
            especiado: cat?.especiado ?? null,
          }
        })
      }

      // ── Editorial content (news, events, awards, announcements) ───────────
      const { data: editorialData, error: editorialError } = await sb
        .from('editorial_feed')
        .select('id, type, title, body, image_url, source_name, source_url, event_date, location, published_at')
        .order('published_at', { ascending: false })
        .limit(30)

      if (editorialError) {
        console.warn('[feed] editorial error:', editorialError?.message)
        feedPartialError.value = true
      }

      const editorialItems = (editorialData || []).map(item => ({
        ...item,
        source: 'editorial',
        created_at: item.published_at,
      }))

      // ── Merge: social first, editorial interleaved every 3 social items ──
      // Sort each list by timestamp independently, then weave editorial in
      // so user activity always appears before news items of the same era.
      socialItems.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      editorialItems.sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

      const all = []
      let eIdx = 0
      const SOCIAL_PER_EDITORIAL = 3
      for (let i = 0; i < socialItems.length; i++) {
        all.push(socialItems[i])
        // After every N social items, inject one editorial item
        if ((i + 1) % SOCIAL_PER_EDITORIAL === 0 && eIdx < editorialItems.length) {
          all.push(editorialItems[eIdx++])
        }
      }
      // Append any remaining editorial items at the end
      while (eIdx < editorialItems.length) all.push(editorialItems[eIdx++])

      feedItems.value = all
    } catch (err) {
      console.error('useFeed loadFeed error:', err?.message)
      feedError.value = true
    } finally {
      feedLoading.value = false
    }
  }

  return { feedItems, feedLoading, feedError, displayNames, loadFeed }
}
