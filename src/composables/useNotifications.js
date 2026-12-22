import { ref } from 'vue'
import { sb } from '../lib/supabase.js'
import { currentUser } from './useAuth.js'

// Persistent "what happened" stream. Unlike the inbox (things that need an
// answer) these survive the toast and the tab close. Backed by the
// notifications table (supabase/migrations/20261222_notifications.sql).
export const notifications = ref([])
export const unreadNotifCount = ref(0)

function refreshUnread() {
  unreadNotifCount.value = notifications.value.filter(n => !n.read_at).length
}

export function useNotifications() {

  async function loadNotifications() {
    if (!currentUser.value) return
    try {
      const { data, error } = await sb
        .from('notifications')
        .select('*')
        .eq('user_id', currentUser.value.id)
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) { console.warn('loadNotifications failed:', error.message); return }
      notifications.value = data || []
      refreshUnread()
    } catch (e) {
      console.warn('loadNotifications failed:', e?.message)
    }
  }

  async function markNotifRead(id) {
    const n = notifications.value.find(x => x.id === id)
    if (!n || n.read_at) return
    const now = new Date().toISOString()
    n.read_at = now
    refreshUnread()
    const { error } = await sb
      .from('notifications')
      .update({ read_at: now })
      .eq('id', id)
      .eq('user_id', currentUser.value.id)
    if (error) {
      n.read_at = null
      refreshUnread()
      console.warn('markNotifRead failed:', error.message)
    }
  }

  async function markAllNotifsRead() {
    const unread = notifications.value.filter(n => !n.read_at).map(n => n.id)
    if (!unread.length) return
    const now = new Date().toISOString()
    notifications.value.forEach(n => { if (!n.read_at) n.read_at = now })
    refreshUnread()
    const { error } = await sb
      .from('notifications')
      .update({ read_at: now })
      .in('id', unread)
      .eq('user_id', currentUser.value.id)
    if (error) {
      console.warn('markAllNotifsRead failed:', error.message)
      await loadNotifications()
    }
  }

  // Best-effort write: a missing migration or RLS rejection must never block
  // the action that earned the notification.
  async function notify({ type, userId, objectId = null, payload = {} }) {
    if (!currentUser.value) return
    try {
      const { error } = await sb.from('notifications').insert({
        user_id:     userId,
        type,
        actor_id:    currentUser.value.id,
        actor_email: currentUser.value.email,
        object_id:   objectId,
        payload,
      })
      if (error) console.warn('notification insert failed:', error.message)
    } catch (e) {
      console.warn('notification insert failed:', e?.message)
    }
  }

  return { notifications, unreadNotifCount, loadNotifications, markNotifRead, markAllNotifsRead, notify }
}
