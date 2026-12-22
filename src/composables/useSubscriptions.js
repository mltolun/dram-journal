import { ref } from 'vue'
import { sb } from '../lib/supabase.js'
import { currentUser } from './useAuth.js'
import { useNotifications } from './useNotifications.js'
import { displayNameFromEmail } from '../lib/tasteMatches.js'

export const pendingRequests     = ref([])   // people who want to follow me
export const sentRequests        = ref([])   // follow requests I sent (pending)
export const myFollowing         = ref([])   // people I follow (accepted)
export const myFollowers         = ref([])   // people who follow me (accepted)
export const subscriptionsLoaded = ref(false)
export const subscriptionsError  = ref(false)

// ── Queue a notification row (non-fatal — never blocks the UI action) ─────────

async function queueNotification(type, toEmail, fromEmail, meta = null) {
  try {
    const row = { type, to_email: toEmail, from_email: fromEmail }
    if (meta) row.meta = JSON.stringify(meta)
    await sb.from('pending_notifications').insert(row)
  } catch (err) {
    console.warn('queueNotification failed:', err?.message)
  }
}

// Relationship between the signed-in user and a candidate id, from the
// already-loaded subscription rows. 'accepted' = I follow them.
export function relationshipStatus(candidateId) {
  if (!candidateId) return 'none'
  if (myFollowing.value.some(s => s.following_id === candidateId)) return 'accepted'
  if (sentRequests.value.some(s => s.following_id === candidateId)) return 'pending_outgoing'
  if (pendingRequests.value.some(s => s.follower_id === candidateId)) return 'pending_incoming'
  if (myFollowers.value.some(s => s.follower_id === candidateId)) return 'follower'
  return 'none'
}

export function useSubscriptions() {

  // ── Load all subscription rows for current user ──────────────────────────

  async function loadSubscriptions() {
    if (!currentUser.value) return
    const uid = currentUser.value.id
    subscriptionsError.value = false

    const { data, error } = await sb
      .from('subscriptions')
      .select('*')
      .or(`follower_id.eq.${uid},following_id.eq.${uid}`)

    if (error) { console.error('loadSubscriptions failed:', error.message); subscriptionsError.value = true; return }

    pendingRequests.value = data.filter(
      r => r.following_id === uid && r.status === 'pending'
    )
    sentRequests.value = data.filter(
      r => r.follower_id === uid && r.status === 'pending'
    )
    myFollowing.value = data.filter(
      r => r.follower_id === uid && r.status === 'accepted'
    )
    myFollowers.value = data.filter(
      r => r.following_id === uid && r.status === 'accepted'
    )
    subscriptionsLoaded.value = true
  }

  // ── Send a follow request ─────────────────────────────────────────────────

  async function requestFollowByEmail(email) {
    const uid = currentUser.value?.id
    if (!uid) throw new Error('Not authenticated')

    const normalized = email.trim().toLowerCase()

    if (normalized === currentUser.value?.email?.toLowerCase()) throw new Error('SELF')

    const { data: targetId, error: rpcError } = await sb
      .rpc('get_user_id_by_email', { p_email: normalized })

    // Generic failure — do not reveal whether the email has an account.
    if (rpcError || !targetId) throw new Error('NOT_FOUND')

    const { error } = await sb
      .from('subscriptions')
      .insert({
        follower_id:     uid,
        following_id:    targetId,
        status:          'pending',
        follower_email:  currentUser.value.email?.toLowerCase(),
        following_email: normalized,
      })

    if (error) {
      if (error.code === '23505') throw new Error('DUPLICATE')
      throw error
    }

    await loadSubscriptions()

    // Queue notification — daily Action will send the email
    queueNotification('follow_request', normalized, currentUser.value.email)
  }

  // ── Follow a discoverable user by id (taste matches, bottle pages) ────────
  // The DB trigger stamps emails and forces status=pending; the returned row
  // carries the candidate's email so the usual notification queue still works.
  async function requestFollowById(targetId, matchContext = null) {
    const uid = currentUser.value?.id
    if (!uid) throw new Error('Not authenticated')
    if (!targetId || targetId === uid) throw new Error('SELF')
    const { data, error } = await sb.from('subscriptions').insert({
      follower_id: uid,
      following_id: targetId,
      status: 'pending',
      follower_email: currentUser.value.email?.toLowerCase(),
    }).select('*').single()
    if (error) {
      if (error.code === '23505') throw new Error('DUPLICATE')
      throw error
    }
    await loadSubscriptions()
    const toEmail = data?.following_email
    if (toEmail) {
      const meta = matchContext ? {
        match_kind: matchContext.kind || 'kindred',
        shared_loved_names: (matchContext.shared_loved_names || []).slice(0, 2),
        common_rated_count: matchContext.common_rated_count || 0,
        shared_wishlist_count: matchContext.shared_wishlist_count || 0,
        from_display_name: String(currentUser.value.user_metadata?.display_name || '').trim().slice(0, 40)
          || displayNameFromEmail(currentUser.value.email),
      } : null
      await queueNotification('follow_request', toEmail, currentUser.value.email, meta)
    }
    try {
      const { notify } = useNotifications()
      await notify({
        type: 'follow_request',
        userId: targetId,
        objectId: data?.id || null,
        payload: { from_email: currentUser.value.email },
      })
    } catch { /* in-app notice is best-effort */ }
    return data
  }

  // ── Accept a pending request ──────────────────────────────────────────────
  // requesterEmail passed in from SubscriptionsPanel which already has it

  async function acceptRequest(subscriptionId, requesterEmail, requesterId = null) {
    const { error } = await sb
      .from('subscriptions')
      .update({ status: 'accepted' })
      .eq('id', subscriptionId)
      .eq('following_id', currentUser.value?.id)

    if (error) throw error
    await loadSubscriptions()

    // Queue notification — daily Action will send the email
    if (requesterEmail) {
      queueNotification('follow_accepted', requesterEmail, currentUser.value.email)
    }
    // Persistent in-app notice for the requester (survives the e-mail delay)
    if (requesterId) {
      const { notify } = useNotifications()
      await notify({
        type:     'follow_accepted',
        userId:   requesterId,
        objectId: subscriptionId,
        payload:  { from_email: currentUser.value.email },
      })
    }
  }

  // ── Decline / remove a subscription ──────────────────────────────────────

  async function removeSubscription(subscriptionId) {
    const { error } = await sb
      .from('subscriptions')
      .delete()
      .eq('id', subscriptionId)

    if (error) throw error
    await loadSubscriptions()
  }

  // ── Log a user activity event ─────────────────────────────────────────────

  async function logActivity({ type, whiskyId, whiskyName, distillery, rating, notes }) {
    const uid = currentUser.value?.id
    if (!uid) return

    // whisky_id is a uuid column — only pass it if it looks like a real UUID,
    // not a Date.now() timestamp fallback from WhiskyModal
    const isUuid = typeof whiskyId === 'string' && /^[0-9a-f-]{36}$/.test(whiskyId)

    const { error } = await sb.from('activity_feed').insert({
      user_id:           uid,
      type,
      whisky_id:         isUuid ? whiskyId : null,
      whisky_name:       whiskyName,
      whisky_distillery: distillery ?? null,
      rating:            rating ?? null,
      notes:             notes  ?? null,
    })

    if (error) console.error('activity_feed insert failed:', error.message)
  }

  return {
    pendingRequests,
    sentRequests,
    myFollowing,
    myFollowers,
    subscriptionsLoaded,
    loadSubscriptions,
    requestFollowByEmail,
    requestFollowById,
    acceptRequest,
    removeSubscription,
    logActivity,
  }
}
