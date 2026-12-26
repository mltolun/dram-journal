<template>
  <div class="subs-overlay" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.inbox" @click.self="$emit('close')">
    <div class="subs-panel inbox-panel">

      <!-- Header -->
      <div class="subs-header">
        <div class="subs-header-top">
          <div class="subs-title">
            {{ t.inbox }}
            <span v-if="totalCount" class="inbox-unread-badge">{{ totalCount }}<span class="sr-only"> {{ t.unreadShort }}</span></span>
          </div>
          <div class="inbox-header-actions">
            <button v-if="activeTab === 'inbox' && unreadCount" class="mark-all-btn" @click="doMarkAllRead">
              {{ t.markAllRead }}
            </button>
            <button v-else-if="activeTab === 'updates' && unreadNotifCount" class="mark-all-btn" @click="doMarkAllNotifsRead">
              {{ t.markAllRead }}
            </button>
            <button class="subs-close" :aria-label="t.close" @click="$emit('close')"><XIcon :size="14" aria-hidden="true" /></button>
          </div>
        </div>

        <!-- Tabs -->
        <div class="inbox-tabs" role="tablist" :aria-label="t.inbox" @keydown="onTabKeydown">
          <button
            id="inbox-tab-inbox"
            class="inbox-tab"
            :class="{ active: activeTab === 'inbox' }"
            role="tab"
            :tabindex="activeTab === 'inbox' ? 0 : -1"
            aria-controls="inbox-panel-inbox"
            :aria-selected="activeTab === 'inbox'"
            @click="switchTab('inbox')"
          >
            <InboxIcon :size="12" aria-hidden="true" />
            {{ t.inboxTab }}
            <span v-if="unreadCount" class="tab-badge">{{ unreadCount }}</span>
          </button>
          <button
            id="inbox-tab-updates"
            class="inbox-tab"
            :class="{ active: activeTab === 'updates' }"
            role="tab"
            :tabindex="activeTab === 'updates' ? 0 : -1"
            aria-controls="inbox-panel-updates"
            :aria-selected="activeTab === 'updates'"
            @click="switchTab('updates')"
          >
            <BellIcon :size="12" aria-hidden="true" />
            {{ t.updatesTab }}
            <span v-if="unreadNotifCount" class="tab-badge">{{ unreadNotifCount }}</span>
          </button>
          <button
            id="inbox-tab-sent"
            class="inbox-tab"
            :class="{ active: activeTab === 'sent' }"
            role="tab"
            :tabindex="activeTab === 'sent' ? 0 : -1"
            aria-controls="inbox-panel-sent"
            :aria-selected="activeTab === 'sent'"
            @click="switchTab('sent')"
          >
            <SendIcon :size="12" aria-hidden="true" />
            {{ t.sentTab }}
          </button>
        </div>
      </div>

      <!-- ── INBOX TAB ── -->
      <template v-if="activeTab === 'inbox'">
        <!-- Empty state -->
        <div v-if="allItems.length === 0" id="inbox-panel-inbox" role="tabpanel" aria-labelledby="inbox-tab-inbox" class="inbox-empty">
          <div class="empty-icon"><MailboxIcon :size="36" /></div>
          <div>{{ t.inboxEmpty }}</div>
        </div>

        <div v-else class="inbox-list" id="inbox-panel-inbox" role="tabpanel" aria-labelledby="inbox-tab-inbox">

          <!-- ── Follow request items ── -->
          <div
            v-for="req in pendingRequests"
            :key="`follow-${req.id}`"
            class="inbox-item inbox-item--follow"
          >
            <div class="inbox-item-header">
              <div class="inbox-meta">
                <span class="inbox-type-pill inbox-type-pill--follow">{{ t.followRequest }}</span>
                <span class="inbox-dot">·</span>
                <span class="inbox-date">{{ formatDate(req.created_at) }}</span>
              </div>
            </div>

            <div class="inbox-follow-from">
              <span class="inbox-follow-email">{{ displayLabelFor(req) }}</span>
              {{ t.wantsToFollow }}
            </div>
            <div v-if="pendingPalate(req)" class="inbox-follow-match">
              <span>{{ t.tasteRequestPreviewMatch }} · {{ pendingMatchLine(req) }}</span>
              <button type="button" class="inbox-match-preview" @click="previewMatch = pendingPalate(req)">{{ t.tastePreviewPalate }}</button>
            </div>

            <div class="inbox-follow-actions">
              <button
                class="follow-accept-btn"
                @click="doAccept(req.id, req.follower_email, req.follower_id)"
                :disabled="actioning === req.id"
                :aria-busy="actioning === req.id"
                :aria-label="actioning === req.id ? t.processing : `${t.accept}: ${displayLabelFor(req)}`"
              >
                {{ actioning === req.id ? t.processing : t.accept }}
              </button>
              <button
                class="follow-decline-btn"
                @click="doDecline(req.id)"
                :disabled="actioning === req.id"
                :aria-busy="actioning === req.id"
                :aria-label="`${t.decline}: ${displayLabelFor(req)}`"
              >
                {{ t.decline }}
              </button>
            </div>
          </div>

          <!-- ── Inbox message items ── -->
          <div
            v-for="msg in inbox"
            :key="`msg-${msg.id}`"
            class="inbox-item inbox-item--btn"
            :class="{ unread: !msg.read, 'is-expanded': expanded === msg.id }"
            @click="onItemClick($event, () => expand(msg))"
          >
            <div class="inbox-item-header">
              <div class="inbox-meta">
                <!-- Feature request update -->
                <template v-if="msg.whisky_payload?.msg_type === 'feature_request'">
                  <span class="inbox-type-pill inbox-type-pill--feature">{{ t.featureUpdate }}</span>
                  <span class="inbox-dot">·</span>
                  <span class="inbox-date">{{ formatDate(msg.created_at) }}</span>
                </template>
                <!-- Shared dram -->
                <template v-else>
                  <span class="inbox-type-pill inbox-type-pill--whisky"><GlassWaterIcon :size="10" aria-hidden="true" style="display:inline;vertical-align:middle;margin-right:3px;" />{{ t.sharedDram }}</span>
                  <span class="inbox-dot">·</span>
                  <span class="inbox-from">{{ senderLabel(msg) }}</span>
                  <span class="inbox-dot">·</span>
                  <span class="inbox-date">{{ formatDate(msg.created_at) }}</span>
                </template>
              </div>
              <button class="inbox-delete" type="button" @click.stop="confirmDelete(msg.id, false)" :aria-label="`${t.deleteMessage}: ${msg.whisky_payload?.name || senderLabel(msg)}`" :title="t.deleteMessage"><XIcon :size="12" aria-hidden="true" /></button>
            </div>

            <!-- Feature request message body -->
            <template v-if="msg.whisky_payload?.msg_type === 'feature_request'">
              <div class="inbox-whisky-name">{{ msg.whisky_payload.feature_title }}</div>
              <div class="inbox-fr-status" :class="`inbox-fr-status--${msg.whisky_payload.status}`">
                <component :is="FR_STATUS_ICONS[msg.whisky_payload.status]" :size="11" style="display:inline;vertical-align:middle;margin-right:3px;" />
                {{ FR_STATUS_LABELS[msg.whisky_payload.status] || msg.whisky_payload.status }}
              </div>
              <div v-if="msg.whisky_payload.admin_note" class="inbox-fr-note">
                "{{ msg.whisky_payload.admin_note }}"
              </div>
            </template>

            <!-- Shared whisky message body -->
            <template v-else>
              <button
                type="button"
                class="inbox-whisky-name inbox-item-toggle"
                :aria-expanded="expanded === msg.id"
                :aria-controls="`inbox-detail-${msg.id}`"
                @click.stop="expand(msg)"
              >{{ msg.whisky_payload.name }}</button>
              <div v-if="msg.whisky_payload.distillery" class="inbox-whisky-sub">
                {{ msg.whisky_payload.distillery }}
                <template v-if="msg.whisky_payload.age"> · {{ msg.whisky_payload.age }}</template>
              </div>
              <div v-if="expanded === msg.id" :id="`inbox-detail-${msg.id}`" class="inbox-detail">
                <div v-if="msg.whisky_payload._message" class="inbox-sender-message">
                  {{ msg.whisky_payload._message }}
                </div>
                <div v-if="msg.whisky_payload.notes" class="inbox-notes">
                  "{{ msg.whisky_payload.notes }}"
                </div>
                <div class="inbox-bars">
                  <div v-for="a in ATTRS" :key="a" class="inbox-bar-row">
                    <span class="inbox-bar-lbl">{{ ATTR_LABELS[a] }}</span>
                    <div class="inbox-bar-track">
                      <div class="inbox-bar-fill" :style="{ width: (msg.whisky_payload[a] || 0) * 20 + '%' }"></div>
                    </div>
                    <span class="inbox-bar-val">{{ msg.whisky_payload[a] || 0 }}</span>
                  </div>
                </div>
                <div v-if="msg.whisky_payload.rating" class="inbox-rating">
                  <StarIcon :size="11" aria-hidden="true" /> {{ msg.whisky_payload.rating }} / 5
                </div>
                <button v-if="msg.whisky_payload.msg_type !== 'feature_request'" type="button" class="inbox-save-btn"
                  :disabled="addedIds.has(msg.id)" @click.stop="addSharedToWishlist(msg)">
                  {{ addedIds.has(msg.id) ? t.added : t.addToMyWishlist }}
                </button>

                <!-- Reply closes the loop: without it a shared dram is one-way. -->
                <div class="inbox-safety">
                  <button type="button" class="inbox-safety-btn" @click.stop="doReport(msg)">{{ t.report }}</button>
                  <button type="button" class="inbox-safety-btn" @click.stop="doBlock(msg)">{{ t.block }}</button>
                </div>
                <div v-if="msg.whisky_payload.msg_type !== 'feature_request'" class="inbox-reply">
                  <div class="inbox-reply-presets">
                    <button v-for="p in replyPresets" :key="p" type="button" class="inbox-reply-chip"
                      :disabled="replying" @click.stop="reply(msg, p)">{{ p }}</button>
                  </div>
                  <div class="inbox-reply-row">
                    <input v-model="replyText[msg.id]" type="text" class="inbox-reply-input"
                      :placeholder="t.replyPlaceholder" :aria-label="t.replyPlaceholder" maxlength="280"
                      @click.stop @keydown.enter.prevent="reply(msg, replyText[msg.id])" />
                    <button type="button" class="inbox-reply-send"
                      :disabled="replying || !(replyText[msg.id] || '').trim()"
                      @click.stop="reply(msg, replyText[msg.id])">{{ t.replySend }}</button>
                  </div>
                </div>
              </div>
              <button
                type="button"
                class="inbox-expand-toggle"
                :aria-expanded="expanded === msg.id"
                :aria-controls="`inbox-detail-${msg.id}`"
                @click.stop="expand(msg)"
              >
                <span class="inbox-expand-hint" aria-hidden="true">{{ expanded === msg.id ? t.frLess : t.frDetails }}</span>
              </button>
            </template>
          </div>

        </div>
      </template>

      <!-- ── UPDATES TAB (persistent notifications) ── -->
      <template v-else-if="activeTab === 'updates'">
        <div v-if="notifications.length === 0" id="inbox-panel-updates" role="tabpanel" aria-labelledby="inbox-tab-updates" class="inbox-empty">
          <div class="empty-icon"><BellIcon :size="36" /></div>
          <div>{{ t.updatesEmpty }}</div>
        </div>
        <div v-else class="inbox-list" id="inbox-panel-updates" role="tabpanel" aria-labelledby="inbox-tab-updates">
          <div
            v-for="n in notifications"
            :key="n.id"
            class="inbox-item inbox-item--btn"
            :class="{ unread: !n.read_at }"
            role="button" tabindex="0"
            @click="openNotification(n)"
            @keydown.enter.prevent="openNotification(n)"
            @keydown.space.prevent="openNotification(n)"
          >
            <div class="inbox-item-header">
              <div class="inbox-meta">
                <span class="inbox-type-pill" :class="n.type === 'badge' ? 'inbox-type-pill--whisky' : 'inbox-type-pill--follow'">
                  {{ n.type === 'badge' ? t.notifBadge : t.notifFollow }}
                </span>
                <span class="inbox-dot">·</span>
                <span class="inbox-date">{{ formatDate(n.created_at) }}</span>
              </div>
            </div>
            <div class="inbox-whisky-name">{{ notifTitle(n) }}</div>
            <div class="inbox-whisky-sub">{{ notifBody(n) }}</div>
          </div>
        </div>
      </template>

      <!-- ── SENT TAB ── -->
      <template v-else-if="activeTab === 'sent'">
        <div v-if="sentLoading" id="inbox-panel-sent" role="tabpanel" aria-labelledby="inbox-tab-sent" class="inbox-empty">
          <div class="inbox-loading-txt" role="status">{{ t.loading }}</div>
        </div>

        <div v-else-if="sent.length === 0" id="inbox-panel-sent" role="tabpanel" aria-labelledby="inbox-tab-sent" class="inbox-empty">
          <div class="empty-icon"><SendIcon :size="36" /></div>
          <div>{{ t.sentEmpty }}</div>
        </div>

        <div v-else class="inbox-list" id="inbox-panel-sent" role="tabpanel" aria-labelledby="inbox-tab-sent">
          <div
            v-for="msg in sent"
            :key="`sent-${msg.id}`"
            class="inbox-item inbox-item--btn"
            :class="{ 'is-expanded': expandedSentId === msg.id }"
            @click="onItemClick($event, () => expandSent(msg))"
          >
            <div class="inbox-item-header">
              <div class="inbox-meta">
                <span class="inbox-type-pill inbox-type-pill--whisky">
                  <GlassWaterIcon :size="10" aria-hidden="true" style="display:inline;vertical-align:middle;margin-right:3px;" />
                  {{ t.sharedDram }}
                </span>
                <span class="inbox-dot">·</span>
                <span class="inbox-to">{{ msg.recipient_email }}</span>
                <span class="inbox-dot">·</span>
                <span class="inbox-date">{{ formatDate(msg.created_at) }}</span>
              </div>
              <button class="inbox-delete" type="button" @click.stop="confirmDelete(msg.id, true)" :aria-label="`${t.deleteMessage}: ${msg.whisky_payload?.name || msg.recipient_email || ''}`" :title="t.deleteMessage"><XIcon :size="12" aria-hidden="true" /></button>
            </div>

            <button
              type="button"
              class="inbox-whisky-name inbox-item-toggle"
              :aria-expanded="expandedSentId === msg.id"
              :aria-controls="`inbox-sent-detail-${msg.id}`"
              @click.stop="expandSent(msg)"
            >{{ msg.whisky_payload?.name }}</button>
            <div v-if="msg.whisky_payload?.distillery" class="inbox-whisky-sub">
              {{ msg.whisky_payload.distillery }}
              <template v-if="msg.whisky_payload.age"> · {{ msg.whisky_payload.age }}</template>
            </div>

            <div v-if="expandedSentId === msg.id" :id="`inbox-sent-detail-${msg.id}`" class="inbox-detail">
              <div v-if="msg.whisky_payload?._message" class="inbox-sender-message">
                {{ msg.whisky_payload._message }}
              </div>
              <div v-if="msg.whisky_payload?.notes" class="inbox-notes">
                "{{ msg.whisky_payload.notes }}"
              </div>
              <div class="inbox-bars">
                <div v-for="a in ATTRS" :key="a" class="inbox-bar-row">
                  <span class="inbox-bar-lbl">{{ ATTR_LABELS[a] }}</span>
                  <div class="inbox-bar-track">
                    <div class="inbox-bar-fill" :style="{ width: (msg.whisky_payload?.[a] || 0) * 20 + '%' }"></div>
                  </div>
                  <span class="inbox-bar-val">{{ msg.whisky_payload?.[a] || 0 }}</span>
                </div>
              </div>
              <div v-if="msg.whisky_payload?.rating" class="inbox-rating">
                <StarIcon :size="11" aria-hidden="true" /> {{ msg.whisky_payload.rating }} / 5
              </div>
            </div>
            <button
              type="button"
              class="inbox-expand-toggle"
              :aria-expanded="expandedSentId === msg.id"
              :aria-controls="`inbox-sent-detail-${msg.id}`"
              @click.stop="expandSent(msg)"
            >
              <span class="inbox-expand-hint" aria-hidden="true">{{ expandedSentId === msg.id ? t.frLess : t.frDetails }}</span>
            </button>
          </div>
        </div>
      </template>

    </div>
    <TastePalatePreview
      v-if="previewMatch"
      :candidate-id="previewMatch.user_id"
      :match="previewMatch"
      @close="previewMatch = null"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { Sparkles as SparklesIcon, Settings as SettingsIcon, Check as CheckIcon, X as XIcon, GlassWater as GlassWaterIcon, Mailbox as MailboxIcon, Star as StarIcon, Inbox as InboxIcon, Send as SendIcon, Bell as BellIcon } from 'lucide-vue-next'
import { useMessages, inbox, sent, unreadCount } from '../composables/useMessages.js'
import { useNotifications } from '../composables/useNotifications.js'
import { statsOpen } from '../composables/usePanels.js'
import { useSubscriptions, pendingRequests } from '../composables/useSubscriptions.js'
import { useI18n } from '../composables/useI18n.js'
import { useDialog } from '../composables/useDialog.js'
import { useToast } from '../composables/useToast.js'
import { useConfirm } from '../composables/useConfirm.js'
import { useWhiskies } from '../composables/useWhiskies.js'
import { useTasteMatches } from '../composables/useTasteMatches.js'
import TastePalatePreview from './TastePalatePreview.vue'
import { blockUser, reportMessage } from '../lib/blocking.js'
import { displayNameFromEmail, kindLabelKey, matchKind, matchReasons } from '../lib/tasteMatches.js'
import { pickImportFields } from '../lib/shareImport.js'
import { track } from '../lib/analytics.js'

const emit = defineEmits(['close'])

const { loadInbox, loadSent, markRead, markAllRead, deleteMessage, deleteSentMessage, sendMessage } = useMessages()
const { notifications, unreadNotifCount, loadNotifications, markNotifRead, markAllNotifsRead } = useNotifications()
const { loadSubscriptions, acceptRequest, removeSubscription } = useSubscriptions()
const { loadPalate } = useTasteMatches()
const pendingPalates = ref({})
const previewMatch = ref(null)

function pendingPalate(req) { return pendingPalates.value[req.follower_id] || null }
function displayLabelFor(req) { return displayNameFromEmail(req.follower_email, t.value.dramFriend || 'Dram friend') }
function pendingMatchLine(req) {
  const m = pendingPalate(req)
  if (!m) return ''
  const kind = t.value[kindLabelKey(matchKind(m))] || ''
  const reason = matchReasons(m, t.value, 1)[0] || ''
  return [kind, reason].filter(Boolean).join(' — ')
}
const { t, locale } = useI18n()
const { confirmAction } = useConfirm()
const { insertWhisky } = useWhiskies()
const { toast } = useToast()

const rootEl = ref(null)
useDialog(rootEl, { onClose: () => emit('close') })

const ATTRS = ['dulzor', 'ahumado', 'cuerpo', 'frutado', 'especiado']
const ATTR_LABELS = computed(() => t.value.attrs)

const FR_STATUS_LABELS = computed(() => ({
  accepted:    t.value.frStatusAccepted,
  in_progress: t.value.frStatusInProgress,
  done:        t.value.frStatusDone,
  declined:    t.value.frStatusDeclined,
}))

const FR_STATUS_ICONS = {
  accepted:    SparklesIcon,
  in_progress: SettingsIcon,
  done:        CheckIcon,
  declined:    XIcon,
}

const activeTab      = ref('inbox')
const expanded       = ref(null)
const expandedSentId = ref(null)
const actioning      = ref(null)
const sentLoading    = ref(false)
const sentLoaded     = ref(false)

// Total badge count: unread messages + pending follow requests
const totalCount = computed(() =>
  unreadCount.value + pendingRequests.value.length + unreadNotifCount.value
)

// Used to check empty state
const allItems = computed(() =>
  [...pendingRequests.value, ...inbox.value]
)

onMounted(async () => {
  try {
    await Promise.all([loadInbox(), loadSubscriptions(), loadNotifications()])
  } catch (e) {
    // A failed load must not look like an empty inbox.
    console.error('Inbox load failed:', e)
    toast('⚠ ' + t.value.loadFailed)
  }
  await Promise.allSettled(pendingRequests.value.map(req =>
    loadPalate(req.follower_id).then(data => {
      if (data) pendingPalates.value = { ...pendingPalates.value, [req.follower_id]: data }
    })
  ))
})

// Card-body click toggles the item, but only when the click did not land on a
// real control (buttons/inputs inside the detail handle their own events).
function onItemClick(e, toggle) {
  if (e.target.closest('button, input, textarea, select, a, label')) return
  toggle()
}

const INBOX_TABS = ['inbox', 'updates', 'sent']
function onTabKeydown(e) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  const idx = INBOX_TABS.indexOf(activeTab.value)
  let nextIdx = idx
  if (e.key === 'ArrowRight') nextIdx = (idx + 1) % INBOX_TABS.length
  else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + INBOX_TABS.length) % INBOX_TABS.length
  else if (e.key === 'Home') nextIdx = 0
  else if (e.key === 'End') nextIdx = INBOX_TABS.length - 1
  switchTab(INBOX_TABS[nextIdx])
  document.getElementById(`inbox-tab-${INBOX_TABS[nextIdx]}`)?.focus()
}

async function switchTab(tab) {
  activeTab.value = tab
  if (tab === 'sent' && !sentLoaded.value) {
    sentLoading.value = true
    try {
      await loadSent()
      sentLoaded.value = true
    } catch (e) {
      console.error('loadSent failed:', e)
      toast('⚠ ' + t.value.loadFailed)
    } finally {
      sentLoading.value = false
    }
  }
}

function expand(msg) {
  if (expanded.value === msg.id) {
    expanded.value = null
  } else {
    expanded.value = msg.id
    if (!msg.read) markRead(msg.id)
  }
}

function expandSent(msg) {
  expandedSentId.value = expandedSentId.value === msg.id ? null : msg.id
}

async function doAccept(id, email, followerId) {
  actioning.value = id
  try {
    await acceptRequest(id, email, followerId)
    toast(t.value.requestAccepted(email))
  } catch (e) {
    console.error('acceptRequest failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  } finally {
    actioning.value = null
  }
}

async function doDecline(id) {
  if (!(await confirmAction({ message: t.value.confirmDecline, confirmLabel: t.value.decline, danger: true }))) return
  actioning.value = id
  try {
    await removeSubscription(id)
    toast(t.value.requestDeclined)
  } catch (e) {
    console.error('decline request failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  } finally {
    actioning.value = null
  }
}

async function doMarkAllRead() {
  try {
    await markAllRead()
  } catch (e) {
    console.error('markAllRead failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  }
}

async function doMarkAllNotifsRead() {
  try {
    await markAllNotifsRead()
  } catch (e) {
    console.error('markAllNotifsRead failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  }
}

function openNotification(n) {
  track('notification_opened', { type: n.type })
  markNotifRead(n.id)
  // Take the notification's CTA to where it happened. Close the inbox first so
  // Escape returns to the app, not to a stacked still-open inbox.
  if (n.type === 'badge') {
    emit('close')
    statsOpen.value = true
  }
}

function senderName(email) {
  return String(email || '').split('@')[0]
}

function notifTitle(n) {
  if (n.type === 'badge') return n.payload?.badge_name || t.value.notifBadge
  if (n.type === 'follow_accepted') return t.value.followAcceptedTitle(senderName(n.actor_email || n.payload?.from_email))
  if (n.type === 'follow_request') return t.value.followRequestTitle?.(senderName(n.actor_email || n.payload?.from_email)) || t.value.notifFollow
  if (n.payload?.kind === 'referral') return t.value.notifReferral
  return t.value.notifFollow
}

function notifBody(n) {
  if (n.type === 'badge') return n.payload?.badge_desc || ''
  if (n.type === 'follow_accepted') return t.value.followAcceptedBody
  return ''
}

const replying = ref(false)
const replyText = ref({})
const replyPresets = computed(() => [t.value.replyThanks, t.value.replyAdded, t.value.replyNotForMe])

async function reply(msg, text) {
  const body = String(text || '').trim()
  if (!body || replying.value) return
  replying.value = true
  try {
    // Strip the sender's note so the reply carries the bottle, not their words.
    const { _message, ...whisky } = msg.whisky_payload || {}
    await sendMessage(msg.sender_id, msg.sender_email, whisky, body)
    track('inbox_replied', { preset: replyPresets.value.includes(body) })
    toast(t.value.replySent)
    replyText.value = { ...replyText.value, [msg.id]: '' }
  } catch (e) {
    console.error('reply failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  } finally {
    replying.value = false
  }
}

const addedIds = ref(new Set())
async function addSharedToWishlist(msg) {
  if (!msg?.whisky_payload || addedIds.value.has(msg.id)) return
  try {
    await insertWhisky({ id: Date.now(), ...pickImportFields(msg.whisky_payload), list: 'wishlist' })
    addedIds.value = new Set([...addedIds.value, msg.id])
    track('inbox_imported', {})
    toast(t.value.whiskyAdded(msg.whisky_payload.name))
  } catch (e) {
    console.error('inbox import failed:', e)
    toast('⚠ ' + (e?.code === 'already-exists' ? t.value.alreadyInCollection : t.value.actionFailed))
  }
}

async function confirmDelete(id, isSent) {
  if (!(await confirmAction({ message: t.value.confirmDeleteMessage, confirmLabel: t.value.deletePermanently, danger: true }))) return
  try {
    if (isSent) await deleteSentMessage(id)
    else await deleteMessage(id)
    toast(t.value.deleted)
  } catch (e) {
    console.error('delete message failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  }
}

function senderLabel(msg) {
  return displayNameFromEmail(msg.sender_email, t.value.dramFriend)
}

async function doReport(msg) {
  if (!(await confirmAction({ message: t.value.confirmReport, confirmLabel: t.value.report }))) return
  try {
    await reportMessage(msg)
    toast(t.value.reportSent)
  } catch (e) {
    console.error('report failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  }
}

async function doBlock(msg) {
  if (!(await confirmAction({ message: t.value.confirmBlock(senderLabel(msg)), confirmLabel: t.value.block, danger: true }))) return
  try {
    await blockUser(msg.sender_id)
    await loadSubscriptions()
    toast(t.value.userBlocked)
  } catch (e) {
    console.error('block failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  }
}

function formatDate(iso) {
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
  font-family: 'Inter', sans-serif; font-weight: 600; letter-spacing: -0.01em;
  font-size: 1.15rem;
  color: var(--text-primary, #F8F4EE);
  display: flex;
  align-items: center;
  gap: 8px;
}

.inbox-unread-badge {
  background: var(--amber);
  color: var(--on-amber);
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  border-radius: 999px;
  padding: 2px 7px;
  line-height: 1.5;
}

/* Tabs */
.inbox-tabs {
  display: flex;
  gap: 0;
  margin: 0 -24px;
}

.inbox-tab {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 16px;
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--peat-light);
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
}

.inbox-tab:hover {
  color: var(--text-secondary);
}

.inbox-tab.active {
  color: var(--amber-light);
  border-bottom-color: var(--amber-light);
}

.tab-badge {
  background: var(--amber);
  color: var(--on-amber);
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  border-radius: 999px;
  padding: 1px 5px;
  line-height: 1.5;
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
.inbox-header-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.inbox-loading-txt {
  opacity: 0.7;
  font-size: 0.78rem;
}
.inbox-save-btn { margin-top: 12px; padding: 8px 14px; border-radius: 999px; border: 0.5px solid var(--amber); background: rgba(200,130,42,0.12); color: var(--amber-light); font: inherit; font-size: 0.78rem; font-weight: 600; cursor: pointer; }
.inbox-save-btn:disabled { opacity: 0.55; cursor: default; }
.inbox-reply { margin-top: 12px; padding-top: 10px; border-top: 0.5px dashed var(--border); }
.inbox-reply-presets { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.inbox-reply-chip { padding: 5px 10px; border-radius: 999px; border: 0.5px solid var(--border); background: none; color: var(--text-secondary); font: inherit; font-size: 0.72rem; cursor: pointer; }
.inbox-reply-chip:hover:not(:disabled) { border-color: var(--amber); color: var(--amber-light); }
.inbox-reply-row { display: flex; gap: 6px; }
.inbox-reply-input { flex: 1; min-width: 0; padding: 8px 10px; border-radius: 6px; border: 0.5px solid var(--border); background: var(--bg-card); color: var(--text-primary); font: inherit; font-size: 0.78rem; }
.inbox-reply-input:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(200,130,42,0.35); }
.inbox-reply-send { padding: 8px 14px; border-radius: 6px; border: 0.5px solid var(--amber); background: var(--amber); color: var(--on-amber); font: inherit; font-size: 0.78rem; font-weight: 600; cursor: pointer; }
.inbox-reply-send:disabled, .inbox-reply-chip:disabled { opacity: 0.5; cursor: default; }
.inbox-item--btn {
  width: 100%;
  text-align: left;
  font: inherit;
  color: inherit;
}
.subs-close:hover { color: var(--text-primary); }

.mark-all-btn {
  background: none;
  border: 0.5px solid var(--border-hi);
  border-radius: 6px;
  padding: 4px 10px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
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
  font-size:0.75rem;
  color: var(--peat-light);
  line-height: 1.7;
}
.empty-icon { font-size: 2rem; margin-bottom: 12px; }

/* List */
.inbox-list {
  display: flex;
  flex-direction: column;
}

/* ── Base item ── */
.inbox-item {
  padding: 16px 24px;
  border-bottom: 0.5px solid var(--border, rgba(200,130,42,0.1));
  cursor: pointer;
  transition: background 0.15s;
  position: relative;
}
.inbox-item:hover { background: rgba(200,130,42,0.04); }
.inbox-item.unread { background: rgba(200,130,42,0.06); }
.inbox-type-pill--feature { background: rgba(29,158,117,0.15); color: var(--success-soft); }
.inbox-fr-status {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  margin: 4px 0 2px;
}
.inbox-fr-status--accepted    { color: var(--amber-light); }
.inbox-fr-status--in_progress { color: var(--amber-light); }
.inbox-fr-status--done        { color: var(--success); }
.inbox-fr-status--declined    { color: var(--peat-light); }
.inbox-fr-note {
  font-size: 0.75rem;
  color: var(--peat-light);
  font-style: italic;
  margin-top: 4px;
  line-height: 1.5;
}
.inbox-item.unread::before {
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

/* ── Follow-request item variant ── */
.inbox-item--follow {
  cursor: default;
  background: rgba(100, 180, 255, 0.04);
  border-left: 2px solid rgba(100, 180, 255, 0.3);
}
.inbox-item--follow:hover { background: rgba(100, 180, 255, 0.07); }

/* Type pills */
.inbox-item-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.inbox-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.inbox-type-pill {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 999px;
  padding: 2px 7px;
}
.inbox-type-pill--follow {
  background: rgba(100,180,255,0.15);
  color: var(--info);
}
.inbox-type-pill--whisky {
  background: rgba(200,130,42,0.15);
  color: var(--amber-light);
}

.inbox-from {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--amber-light);
}
.inbox-to {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-secondary);
  opacity: 0.8;
}
.inbox-dot { color: var(--peat-light); font-size:0.75rem; }
.inbox-date {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
}

.inbox-delete {
  background: none;
  border: none;
  color: var(--peat-light);
  font-size:0.75rem;
  cursor: pointer;
  padding: 10px;
  margin: -6px;
  min-width: 36px;
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0.8;
  transition: opacity 0.15s;
  flex-shrink: 0;
}
.inbox-delete:hover { opacity: 1; color: var(--danger); }

/* Follow request body */
.inbox-follow-from {
  font-family: 'Inter', sans-serif;
  font-size: 0.82rem;
  color: var(--text-secondary);
  line-height: 1.4;
  margin-bottom: 12px;
}
.inbox-follow-email {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.75rem;
  color: var(--text-primary);
  display: block;
  margin-bottom: 2px;
}
.inbox-follow-match {
  display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
  margin: -4px 0 10px; font-size: 0.78rem; color: var(--amber-light); line-height: 1.45;
}
.inbox-match-preview { background: none; border: none; color: var(--amber-light); cursor: pointer; font: inherit; font-size: 0.78rem; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; padding: 2px 0; }
.inbox-follow-actions {
  display: flex;
  gap: 8px;
}
.follow-accept-btn {
  padding: 7px 18px;
  background: rgba(29,158,117,0.15);
  border: 0.5px solid rgba(29,158,117,0.5);
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--success);
  cursor: pointer;
  transition: background 0.15s;
}
.follow-accept-btn:hover:not(:disabled) { background: rgba(29,158,117,0.25); }
.follow-accept-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.follow-decline-btn {
  padding: 7px 14px;
  background: none;
  border: 0.5px solid var(--border);
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--peat-light);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.follow-decline-btn:hover:not(:disabled) {
  background: var(--danger-soft);
  color: var(--danger);
  border-color: var(--danger);
}
.follow-decline-btn:disabled { opacity: 0.5; cursor: not-allowed; }

/* Whisky message body */
.inbox-whisky-name {
  font-family: 'Inter', sans-serif; font-weight: 600; letter-spacing: -0.01em;
  font-size: 1rem;
  color: var(--text-primary);
  line-height: 1.3;
  margin-bottom: 2px;
}
.inbox-whisky-sub {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  margin-bottom: 4px;
}
.inbox-item-toggle {
  display: block;
  width: 100%;
  text-align: left;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
}
.inbox-whisky-name.inbox-item-toggle {
  padding: 6px 0;
  min-height: 32px;
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  letter-spacing: -0.01em;
  font-size: 1rem;
  color: var(--text-primary);
  line-height: 1.3;
  margin-bottom: 2px;
}
.inbox-whisky-name.inbox-item-toggle:hover { color: var(--amber-light); }
.inbox-expand-toggle {
  display: block;
  width: 100%;
  background: none;
  border: none;
  padding: 8px 0 0;
  text-align: left;
  cursor: pointer;
  min-height: 40px;
}
.inbox-expand-hint {
  display: inline-block;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-secondary);
  margin-top: 6px;
  letter-spacing: 0.05em;
  text-decoration: underline;
  text-underline-offset: 3px;
}
@media (pointer: coarse) {
  .inbox-delete { min-width: 40px; min-height: 40px; }
  .inbox-reply-send, .inbox-reply-chip { min-height: 40px; }
}

/* Expanded detail */
.inbox-detail {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 0.5px solid var(--border);
}
.inbox-sender-message {
  font-family: 'Inter', sans-serif;
  font-size: 0.82rem;
  color: var(--text-secondary);
  line-height: 1.6;
  margin-bottom: 10px;
  padding: 8px 12px;
  background: rgba(200,130,42,0.06);
  border-radius: 6px;
}
.inbox-notes {
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  font-style: italic;
  color: var(--peat-light);
  line-height: 1.55;
  margin-bottom: 10px;
  padding-left: 10px;
  border-left: 2px solid rgba(200,130,42,0.3);
}
.inbox-bars { margin-bottom: 8px; }
.inbox-bar-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}
.inbox-bar-lbl {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--peat-light);
  width: 68px;
  flex-shrink: 0;
}
.inbox-bar-track {
  flex: 1;
  height: 4px;
  background: rgba(250,245,236,0.1);
  border-radius: 4px;
  overflow: hidden;
}
.inbox-bar-fill {
  height: 100%;
  background: var(--amber-light);
  border-radius: 4px;
  transition: width 0.3s ease;
}
.inbox-bar-val {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--amber-light);
  width: 12px;
  text-align: right;
}
.inbox-rating {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--amber);
  margin-top: 4px;
}
.inbox-safety { display: flex; gap: 12px; justify-content: flex-end; margin-top: 8px; }
.inbox-safety-btn { background: none; border: none; color: var(--peat-light); font: inherit; font-size: 0.72rem; text-decoration: underline; cursor: pointer; min-height: 32px; }
</style>