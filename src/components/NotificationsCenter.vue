<template>
  <div class="subs-overlay" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.notificationsCenterTitle" @click.self="closePanel">
    <div class="subs-panel notif-panel">

      <!-- Header -->
      <div class="subs-header">
        <div class="subs-header-top">
          <div class="subs-title">
            {{ t.notificationsCenterTitle }}
            <span v-if="unreadNotifCount" class="notif-unread-badge">{{ unreadNotifCount }}<span class="sr-only"> {{ t.unreadShort }}</span></span>
          </div>
          <div class="inbox-header-actions">
            <button v-if="unreadNotifCount" class="mark-all-btn" @click="doMarkAllRead">
              {{ t.markAllRead }}
            </button>
            <button class="subs-close" :aria-label="t.close" @click="closePanel"><XIcon :size="14" aria-hidden="true" /></button>
          </div>
        </div>
      </div>

      <!-- Day groups: Today / Yesterday / date -->
      <div v-if="dayGroups.length === 0" class="inbox-empty">
        <div class="empty-icon"><BellIcon :size="36" /></div>
        <div>{{ t.notificationsEmpty }}</div>
      </div>
      <div v-else class="notif-day-list">
        <div v-for="g in dayGroups" :key="g.key" class="notif-day">
          <div class="notif-day-label">{{ g.label }}</div>
          <div
            v-for="n in g.items"
            :key="n.id"
            class="notif-row"
            :class="{ unread: !n.read_at }"
            role="button"
            tabindex="0"
            @click="openNotification(n)"
            @keydown.enter.prevent="openNotification(n)"
            @keydown.space.prevent="openNotification(n)"
          >
            <div class="notif-row-header">
              <span class="notif-type-pill" :class="pillClass(n.type)">{{ typeLabel(n.type) }}</span>
              <span class="notif-dot">·</span>
              <span class="notif-date">{{ formatDate(n.created_at) }}</span>
            </div>
            <div class="notif-title">{{ notifTitle(n) }}</div>
            <div v-if="notifBody(n)" class="notif-body">{{ notifBody(n) }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { X as XIcon, Bell as BellIcon } from 'lucide-vue-next'
import { useNotifications } from '../composables/useNotifications.js'
import { useI18n } from '../composables/useI18n.js'
import { useDialog } from '../composables/useDialog.js'
import { statsOpen, inboxOpen } from '../composables/usePanels.js'
import { track } from '../lib/analytics.js'

const emit = defineEmits(['close'])

const { t, locale } = useI18n()
const router = useRouter()

const { notifications, unreadNotifCount, loadNotifications, markNotifRead, markAllNotifsRead } = useNotifications()

const rootEl = ref(null)
useDialog(rootEl, { onClose: () => emit('close') })

onMounted(() => { loadNotifications() })

// ── Day grouping (Today / Yesterday / date) ─────────────────────────────────

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

function dayLabel(iso) {
  const d = new Date(iso)
  if (startOfDay(d) === startOfDay(new Date())) return t.value.notifDayToday
  const y = new Date(d)
  y.setDate(y.getDate() - 1)
  if (startOfDay(d) === startOfDay(y)) return t.value.notifDayYesterday
  return d.toLocaleDateString(locale.value === 'es' ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}

const dayGroups = computed(() => {
  const groups = []
  for (const n of notifications.value || []) {
    const key = new Date(n.created_at).toDateString()
    let g = groups.find(x => x.key === key)
    if (!g) { g = { key, label: dayLabel(n.created_at), items: [] }; groups.push(g) }
    g.items.push(n)
  }
  return groups
})

// ── Row copy (same rules as the Inbox "Updates" tab) ────────────────────────

function senderName(email) {
  return String(email || '').split('@')[0]
}

function typeLabel(type) {
  switch (type) {
    case 'badge':          return t.value.notifBadge
    case 'follow_request': return t.value.notifTypeFollowRequest
    case 'follow_accepted': return t.value.notifTypeFollowAccepted
    case 'message':        return t.value.notifTypeMessage
    case 'recommendation': return t.value.notifTypeRecommendation
    case 'quest':          return t.value.notifTypeQuest
    case 'system':         return t.value.notifSystem
    default:               return t.value.notifFollow
  }
}

function pillClass(type) {
  return type === 'badge' ? 'notif-type-pill--whisky' : 'notif-type-pill--follow'
}

function notifTitle(n) {
  switch (n.type) {
    case 'badge': return n.payload?.badge_name || t.value.notifBadge
    case 'follow_accepted':
      return t.value.followAcceptedTitle(senderName(n.actor_email || n.payload?.from_email))
    case 'follow_request':
      return t.value.followRequestTitle?.(senderName(n.actor_email || n.payload?.from_email)) || t.value.notifFollow
    case 'message': return t.value.notifTypeMessage
    case 'recommendation': return t.value.notifTypeRecommendation
    case 'quest': return t.value.notifTypeQuest
    case 'system': return n.payload?.kind === 'referral' ? t.value.notifReferral : t.value.notifSystem
    default: return t.value.notifFollow
  }
}

function notifBody(n) {
  if (n.type === 'badge') return n.payload?.badge_desc || ''
  if (n.type === 'follow_accepted') return t.value.followAcceptedBody
  if (n.type === 'message') return n.payload?.message || n.payload?.text || ''
  if (n.type === 'recommendation') return n.payload?.reason || n.payload?.summary || ''
  if (n.type === 'quest') return n.payload?.progress || ''
  return ''
}

// ── Row interaction: mark read on open + deep link ─────────────────────────

// badge → stats, system → help, everything else → the inbox (Updates tab).
function deepLinkTarget(n) {
  if (n.payload?.kind === 'referral') return 'stats'
  if (n.type === 'badge') return 'stats'
  if (n.type === 'system') return 'help'
  return 'inbox'
}

async function openNotification(n) {
  if (!n.read_at) markNotifRead(n.id)
  track('notification_opened', { type: n.type })
  const target = deepLinkTarget(n)
  if (target === 'stats') {
    emit('close')
    statsOpen.value = true
  } else if (target === 'inbox') {
    emit('close')
    inboxOpen.value = true
  } else if (target === 'help') {
    emit('close')
    router.push('/help')
  }
}

function closePanel() {
  emit('close')
}

async function doMarkAllRead() {
  try {
    await markAllNotifsRead()
  } catch (e) {
    console.warn('markAllNotifsRead failed:', e?.message)
  }
}

function formatDate(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString(locale.value === 'es' ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short' })
}
</script>

<style scoped>
.subs-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.subs-panel {
  background: var(--bg-modal, #1e1408);
  border: 0.5px solid var(--border-hi, rgba(200,130,42,0.35));
  border-radius: 16px;
  width: 100%;
  max-width: 480px;
  max-height: 85vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.subs-header {
  display: flex;
  flex-direction: column;
  padding: 20px 24px 0;
  border-bottom: 0.5px solid var(--border, rgba(200,130,42,0.15));
  position: sticky;
  top: 0;
  background: var(--bg-modal, #1e1408);
  z-index: 2;
}

.subs-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.subs-title {
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  letter-spacing: -0.01em;
  font-size: 1.15rem;
  color: var(--text-primary, #F8F4EE);
  display: flex;
  align-items: center;
  gap: 8px;
}

.notif-unread-badge {
  background: var(--amber);
  color: var(--on-amber);
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  border-radius: 999px;
  padding: 2px 7px;
  line-height: 1.5;
}

.inbox-header-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}

.subs-close {
  background: none;
  border: none;
  color: var(--peat-light);
  font-size: 0.9rem;
  cursor: pointer;
  padding: 10px;
  margin: -6px;
  border-radius: 6px;
  transition: color 0.15s;
  display: flex;
  align-items: center;
  justify-content: center;
}
.subs-close:hover { color: var(--text-primary); }

.mark-all-btn {
  background: none;
  border: 0.5px solid var(--border-hi);
  border-radius: 6px;
  padding: 4px 10px;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--peat-light);
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}
.mark-all-btn:hover { color: var(--amber); border-color: var(--amber); }

/* Empty */
.inbox-empty {
  padding: 40px 24px;
  text-align: center;
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  color: var(--peat-light);
  line-height: 1.7;
}
.empty-icon { font-size: 2rem; margin-bottom: 12px; }

/* Day groups + rows */
.notif-day-list { display: flex; flex-direction: column; }
.notif-day-label {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--peat-light);
  padding: 14px 24px 6px;
}
.notif-row {
  padding: 14px 24px;
  border-bottom: 0.5px solid var(--border, rgba(200,130,42,0.1));
  cursor: pointer;
  transition: background 0.15s;
  position: relative;
}
.notif-row:hover { background: rgba(200,130,42,0.04); }
.notif-row.unread { background: rgba(200,130,42,0.06); }
.notif-row.unread::before {
  content: '';
  position: absolute;
  left: 10px;
  top: 50%;
  transform: translateY(-50%);
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--amber);
}
.notif-row-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.notif-type-pill {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 999px;
  padding: 2px 7px;
}
.notif-type-pill--whisky { background: rgba(200,130,42,0.15); color: var(--amber-light); }
.notif-type-pill--follow { background: rgba(100,180,255,0.15); color: var(--info); }
.notif-dot { color: var(--peat-light); font-size: 0.75rem; }
.notif-date { font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; color: var(--peat-light); }
.notif-title {
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  font-size: 0.95rem;
  color: var(--text-primary);
  line-height: 1.3;
  margin-bottom: 2px;
}
.notif-body {
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  color: var(--peat-light);
  line-height: 1.5;
  margin-bottom: 4px;
}
</style>
