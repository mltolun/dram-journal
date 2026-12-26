import { sb } from './supabase.js'
import { currentUser } from '../composables/useAuth.js'

export async function blockUser(userId) {
  const { error } = await sb.from('blocked_users').upsert({ blocker_id: currentUser.value.id, blocked_id: userId })
  if (error) throw error
  // Drop the follow link in both directions.
  const me = currentUser.value.id
  await sb.from('subscriptions').delete()
    .or(`and(follower_id.eq.${me},following_id.eq.${userId}),and(follower_id.eq.${userId},following_id.eq.${me})`)
}

export async function reportMessage(msg) {
  const { error } = await sb.from('message_reports')
    .insert({ reported_id: msg.sender_id, message_id: String(msg.id), content: msg.whisky_payload })
  if (error) throw error
}
