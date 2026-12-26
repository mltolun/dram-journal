<template>
  <div class="modal-backdrop open" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.shareThisDram" @click.self="$emit('close')">
    <div class="modal modal--sm">
      <div class="modal-header">
        <div class="modal-title">{{ t.shareThisDram }}</div>
        <button class="modal-close" :aria-label="t.close" @click="$emit('close')"><XIcon :size="14" aria-hidden="true" /></button>
      </div>

      <!-- Tabs -->
      <div class="share-tabs" role="tablist" :aria-label="t.shareThisDram" @keydown="onTabKeydown">
        <button id="share-tab-link" class="share-tab" :class="{ active: tab === 'link' }" role="tab" :tabindex="tab === 'link' ? 0 : -1" aria-controls="share-panel-link" :aria-selected="tab === 'link'" @click="setTab('link')">
          <LinkIcon :size="12" aria-hidden="true" /> {{ t.shareLinkTab }}
        </button>
        <button id="share-tab-send" class="share-tab" :class="{ active: tab === 'send' }" role="tab" :tabindex="tab === 'send' ? 0 : -1" aria-controls="share-panel-send" :aria-selected="tab === 'send'" @click="setTab('send')">
          <SendIcon :size="12" aria-hidden="true" /> {{ t.sendToFriendTab }}
          <span v-if="myFollowers.length" class="tab-count">{{ myFollowers.length }}</span>
        </button>
      </div>

      <!-- Link tab -->
      <div v-if="tab === 'link'" id="share-panel-link" class="tab-body" role="tabpanel" aria-labelledby="share-tab-link">
        <p class="share-desc">{{ t.shareDescription }}</p>
        <div class="share-link-box">
          <input ref="linkInput" type="text" :value="shareUrl" readonly :aria-label="t.shareLinkTab" @focus="$event.target.select()">
          <button type="button" :disabled="!shareUrl" :aria-busy="!shareUrl" @click="copy">{{ t.copy }}</button>
        </div>
        <div class="share-tip" role="status">{{ tip }}</div>
      </div>

      <!-- Send to friend tab -->
      <div v-else id="share-panel-send" class="tab-body" role="tabpanel" aria-labelledby="share-tab-send">
        <p class="share-desc">
          {{ t.sendIntroPrefix }} <strong>{{ whisky.name }}</strong> {{ t.sendIntroSuffix }}
        </p>

        <div v-if="myFollowers.length === 0" class="share-empty">
          {{ t.noFollowersYet }}
        </div>

        <div v-else>
          <div class="share-preview">
            <div class="share-preview-top">
              <div class="share-preview-label">{{ t.privacyPreview }}</div>
              <div class="share-preview-count">{{ selectedCount ? t.nSelected(selectedCount) : t.noFriendsSelected }}</div>
            </div>
            <div class="share-preview-row">
              <span v-if="includePhoto">{{ t.photo }}</span>
              <span v-if="includeRating">{{ t.rating }}</span>
              <span v-if="includeNotes">{{ t.personalNotes }}</span>
              <span v-if="!includePhoto || !includeRating || !includeNotes">{{ t.hiddenFields }}: {{ hiddenFieldsLabel }}</span>
            </div>
          </div>

          <div class="audience-presets">
            <button class="preset-btn" :class="{ active: audiencePreset === 'recent' }" :aria-pressed="audiencePreset === 'recent'" @click="applyPreset('recent')">
              {{ t.presetRecent }}
            </button>
            <button class="preset-btn" :class="{ active: audiencePreset === 'all' }" :aria-pressed="audiencePreset === 'all'" @click="applyPreset('all')">
              {{ t.presetAll }}
            </button>
            <button class="preset-btn ghost" @click="applyPreset('clear')">
              {{ t.presetClear }}
            </button>
          </div>

          <div class="privacy-toggles">
            <label class="toggle-pill">
              <input v-model="includePhoto" type="checkbox">
              {{ t.photo }}
            </label>
            <label class="toggle-pill">
              <input v-model="includeRating" type="checkbox">
              {{ t.rating }}
            </label>
            <label class="toggle-pill">
              <input v-model="includeNotes" type="checkbox">
              {{ t.personalNotes }}
            </label>
          </div>

          <!-- Recently sent strip -->
          <div v-if="recentFollowers.length" class="recent-section">
            <div class="recent-label">{{ t.recentlySentTo }}</div>
            <div class="recent-strip">
              <button
                v-for="sub in recentFollowers"
                :key="sub.follower_id"
                class="recent-chip"
                :class="{ sent: selectedRecipientIds.has(sub.follower_id) || sentTo.has(sub.follower_id), sending: sendingTo !== null }"
                :disabled="sendingTo !== null || sentTo.has(sub.follower_id)"
                @click="toggleRecipient(sub)"
                :aria-label="sub.follower_email"
                :aria-pressed="selectedRecipientIds.has(sub.follower_id) || sentTo.has(sub.follower_id)"
                :title="sub.follower_email"
              >
                <div class="chip-avatar" :style="{ background: avatarBg(sub.follower_email), color: avatarFg(sub.follower_email) }">
                  <CheckIcon v-if="selectedRecipientIds.has(sub.follower_id) || sentTo.has(sub.follower_id)" :size="12" />
                  <span v-else>{{ initials(sub.follower_email) }}</span>
                </div>
                <div class="chip-name">{{ firstName(sub.follower_email) }}</div>
              </button>
            </div>
          </div>

          <!-- Search bar -->
          <div class="search-wrap">
            <SearchIcon :size="13" class="search-icon-inner" aria-hidden="true" />
            <input
              v-model="search"
              class="search-input"
              type="search"
              :placeholder="t.searchFriends"
              :aria-label="t.searchFriends"
              autocomplete="off"
              spellcheck="false"
            />
            <button v-if="search" class="search-clear" type="button" :aria-label="t.clearSearch" @click="search = ''"><XIcon :size="11" aria-hidden="true" /></button>
          </div>

          <!-- Scrollable friend list -->
          <div class="follower-list" :class="{ 'follower-list--scroll': filteredFollowers.length > 4 }">
            <div v-if="filteredFollowers.length === 0" class="search-empty" role="status">
              {{ t.noFriendsMatch(search) }}
            </div>
            <button
              v-for="sub in filteredFollowers"
              :key="sub.id"
              class="follower-row"
              :class="{ selected: selectedRecipientIds.has(sub.follower_id), sent: sentTo.has(sub.follower_id), sending: sendingTo !== null }"
              :disabled="sendingTo !== null || sentTo.has(sub.follower_id)"
              :aria-pressed="selectedRecipientIds.has(sub.follower_id) || sentTo.has(sub.follower_id)"
              @click="toggleRecipient(sub)"
            >
              <div class="follower-avatar" :style="{ background: avatarBg(sub.follower_email), color: avatarFg(sub.follower_email) }">
                <CheckIcon v-if="selectedRecipientIds.has(sub.follower_id) || sentTo.has(sub.follower_id)" :size="11" />
                <span v-else>{{ initials(sub.follower_email) }}</span>
              </div>
              <span class="follower-email">{{ sub.follower_email }}</span>
              <span class="follower-action">
                <template v-if="sentTo.has(sub.follower_id)">{{ t.sentState }}</template>
                <template v-else-if="selectedRecipientIds.has(sub.follower_id)">{{ t.selectedState }}</template>
                <template v-else>{{ t.sendAction }} <ArrowRightIcon :size="12" aria-hidden="true" /></template>
              </span>
            </button>
          </div>

          <div class="compose-panel">
            <div class="compose-to">
              <div class="compose-avatar">
                <SendIcon :size="11" />
              </div>
              <span class="compose-email">{{ selectedSummary }}</span>
            </div>
            <textarea
              v-model="message"
              class="share-message"
              :placeholder="t.messagePlaceholder"
              :aria-label="t.messagePlaceholder"
              rows="2"
              maxlength="280"
            ></textarea>
            <button class="btn-send-confirm" @click="sendSelected" :disabled="sendingTo !== null || selectedCount === 0" :aria-busy="sendingTo !== null">
              <SendIcon :size="13" aria-hidden="true" />
              {{ sendingTo !== null ? t.sending : t.sendToN(selectedCount) }}
            </button>
          </div>
        </div>

        <div v-if="sendError" class="share-tip share-error-text" role="alert">{{ sendError }}</div>
      </div>

      <div class="modal-actions modal-actions--single">
        <button class="btn-cancel" @click="$emit('close')">{{ t.close }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { storage } from '../lib/storage.js'
import { shareUrlFor } from '../lib/links.js'
import { ref, computed, onMounted, watch } from 'vue'
import {
  X as XIcon,
  Check as CheckIcon,
  ArrowRight as ArrowRightIcon,
  Link as LinkIcon,
  Send as SendIcon,
  Search as SearchIcon,
} from 'lucide-vue-next'
import { sb } from '../lib/supabase.js'
import { useToast } from '../composables/useToast.js'
import { useI18n } from '../composables/useI18n.js'
import { useDialog } from '../composables/useDialog.js'
import { useMessages } from '../composables/useMessages.js'
import { track } from '../lib/analytics.js'
import { currentUser } from '../composables/useAuth.js'
import { myFollowers, useSubscriptions } from '../composables/useSubscriptions.js'

const RECENT_KEY = 'dram_recent_sends'
const AVATAR_PALETTE = [
  { bg: '#FAEEDA', fg: '#854F0B' },
  { bg: '#E1F5EE', fg: '#0F6E56' },
  { bg: '#EEEDFE', fg: '#3C3489' },
  { bg: '#FAECE7', fg: '#993C1D' },
  { bg: '#E6F1FB', fg: '#0C447C' },
  { bg: '#EAF3DE', fg: '#3B6D11' },
  { bg: '#FBEAF0', fg: '#993556' },
  { bg: '#F1EFE8', fg: '#5F5E5A' },
]

const props = defineProps({
  whisky: Object,
  initialTab: { type: String, default: 'link' },
})
const emit = defineEmits(['close'])

const { toast } = useToast()
const { t } = useI18n()
const { sendMessage } = useMessages()
const { loadSubscriptions } = useSubscriptions()

const tab            = ref(props.initialTab || 'link')
const shareUrl       = ref('')
const tip            = ref('')
const sentTo         = ref(new Set())
const sendingTo      = ref(null)
const sendError      = ref('')
const message        = ref('')
const search         = ref('')
const selectedRecipientIds = ref(new Set())
const audiencePreset = ref('recent')
const includePhoto = ref(true)
const includeRating = ref(true)
const includeNotes = ref(true)
const linkInput = ref(null)
const rootEl = ref(null)
useDialog(rootEl, { onClose: () => emit('close') })

// ── Avatar helpers ──────────────────────────────────────────────
function avatarIndex(email) {
  let hash = 0
  for (const c of (email || '')) hash = (hash * 31 + c.charCodeAt(0)) & 0xffff
  return hash % AVATAR_PALETTE.length
}
function avatarBg(email) { return AVATAR_PALETTE[avatarIndex(email)].bg }
function avatarFg(email) { return AVATAR_PALETTE[avatarIndex(email)].fg }
function initials(email) {
  const [local] = (email || '').split('@')
  const parts = local.split(/[._-]/).filter(Boolean)
  return parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : local.slice(0, 2).toUpperCase()
}
function firstName(email) {
  return (email || '').split('@')[0].split(/[._-]/)[0]
}

// ── Recently sent ───────────────────────────────────────────────
function getRecentIds() {
  try { return JSON.parse(storage.get(RECENT_KEY) || '[]') } catch { return [] }
}
function pushRecentId(id) {
  const ids = [id, ...getRecentIds().filter(x => x !== id)].slice(0, 4)
  storage.set(RECENT_KEY, JSON.stringify(ids))
}

const recentFollowers = computed(() => {
  const ids = getRecentIds()
  return ids
    .map(id => myFollowers.value.find(f => f.follower_id === id))
    .filter(Boolean)
})

const selectedRecipients = computed(() =>
  myFollowers.value.filter(sub =>
    selectedRecipientIds.value.has(sub.follower_id) && !sentTo.value.has(sub.follower_id)
  )
)

const selectedCount = computed(() => selectedRecipients.value.length)

const selectedSummary = computed(() => {
  if (!selectedCount.value) return t.value.chooseFriendsPlural
  return t.value.friendsSelectedCount(selectedCount.value)
})

const hiddenFieldsLabel = computed(() => {
  const hidden = []
  if (!includePhoto.value) hidden.push(t.value.photo)
  if (!includeRating.value) hidden.push(t.value.rating)
  if (!includeNotes.value) hidden.push(t.value.personalNotes)
  return hidden.join(', ')
})

// ── Filtered list ───────────────────────────────────────────────
const filteredFollowers = computed(() => {
  const q = search.value.trim().toLowerCase()
  if (!q) return myFollowers.value
  return myFollowers.value.filter(f =>
    f.follower_email.toLowerCase().includes(q)
  )
})

function setSelected(ids) {
  selectedRecipientIds.value = new Set(ids)
}

function applyPreset(preset) {
  audiencePreset.value = preset
  sendError.value = ''
  if (preset === 'all') {
    setSelected(myFollowers.value.map(sub => sub.follower_id).filter(id => !sentTo.value.has(id)))
    return
  }
  if (preset === 'recent') {
    const ids = recentFollowers.value.map(sub => sub.follower_id).filter(id => !sentTo.value.has(id))
    if (ids.length) {
      setSelected(ids)
      return
    }
  }
  setSelected([])
}

function toggleRecipient(sub) {
  sendError.value = ''
  if (sentTo.value.has(sub.follower_id)) return
  const next = new Set(selectedRecipientIds.value)
  if (next.has(sub.follower_id)) next.delete(sub.follower_id)
  else next.add(sub.follower_id)
  selectedRecipientIds.value = next

  if (next.size === myFollowers.value.length) audiencePreset.value = 'all'
  else if (recentFollowers.value.length && recentFollowers.value.every(r => next.has(r.follower_id))) audiencePreset.value = 'recent'
  else audiencePreset.value = 'manual'
}

const sharePayload = computed(() => {
  const payload = { ...props.whisky }
  if (!includePhoto.value) delete payload.photo_url
  if (!includeRating.value) delete payload.rating
  if (!includeNotes.value) delete payload.notes
  return payload
})

// ── Lifecycle: create the public link lazily, only when the user opens the link tab ──
let linkReady = false
async function ensureShareUrl() {
  if (linkReady) return
  linkReady = true
  tip.value = t.value.generatingLink
  try {
    const uid = currentUser.value?.id
    let query = sb
      .from('shared_whiskies')
      .select('share_id')
      .eq('payload->>id', String(props.whisky.id))
    if (uid) query = query.eq('payload->>user_id', uid)
    const { data: existing } = await query.maybeSingle()

    let shareId
    if (existing) {
      shareId = existing.share_id
    } else {
      const { data, error } = await sb
        .from('shared_whiskies')
        .insert({ payload: sharePayload.value })
        .select('share_id')
        .single()
      if (error) throw error
      shareId = data.share_id
    }

    shareUrl.value = shareUrlFor(shareId)
    storage.set('dj_has_shared', '1')
    track('share_link_created', {})
    try { storage.set('dj_share_count', String((parseInt(storage.get('dj_share_count') || '0', 10) || 0) + 1)) } catch {}
    tip.value = t.value.linkPublicDram
  } catch (e) {
    console.error('Could not generate share link:', e)
    tip.value = t.value.couldNotGenerateLink
  }
}

function setTab(next) {
  tab.value = next
  if (next === 'link') ensureShareUrl()
}

function onTabKeydown(e) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  const next = (e.key === 'ArrowRight' || e.key === 'End') ? (tab.value === 'link' ? 'send' : 'link')
    : (tab.value === 'send' ? 'link' : 'send')
  if (e.key === 'Home') { setTab('link'); document.getElementById('share-tab-link')?.focus(); return }
  if (e.key === 'End') { setTab('send'); document.getElementById('share-tab-send')?.focus(); return }
  setTab(next)
  document.getElementById(`share-tab-${next}`)?.focus()
}

onMounted(async () => {
  tab.value = props.initialTab || 'link'
  if (tab.value === 'link') ensureShareUrl()

  try {
    await loadSubscriptions()
  } catch (e) {
    console.error('ShareModal loadSubscriptions failed:', e)
  }

  if (tab.value === 'send') {
    applyPreset('recent')
    if (!selectedCount.value && myFollowers.value.length === 1) {
      applyPreset('all')
    }
  }
})

watch(() => props.initialTab, next => {
  tab.value = next || 'link'
})

watch(tab, next => {
  if (next === 'send' && selectedCount.value === 0) {
    applyPreset('recent')
    if (!selectedCount.value && myFollowers.value.length === 1) {
      applyPreset('all')
    }
  }
})

// ── Actions ─────────────────────────────────────────────────────
function copy() {
  if (!shareUrl.value) return
  navigator.clipboard.writeText(shareUrl.value)
    .then(() => toast(t.value.linkCopied))
    .catch((e) => {
      console.error('Clipboard copy failed:', e)
      linkInput.value?.focus()
      linkInput.value?.select()
      toast(t.value.linkCopyFailed)
    })
}

async function sendSelected() {
  if (!selectedCount.value) {
    sendError.value = t.value.pickAtLeastOne
    return
  }

  sendingTo.value = 'batch'
  sendError.value = ''
  try {
    const failures = []
    for (const sub of selectedRecipients.value) {
      try {
        await sendMessage(sub.follower_id, sub.follower_email, sharePayload.value, message.value)
        sentTo.value = new Set([...sentTo.value, sub.follower_id])
        pushRecentId(sub.follower_id)
      } catch (err) {
        console.error('sendMessage failed:', err)
        failures.push(sub.follower_email)
      }
    }

    const successCount = selectedRecipients.value.length - failures.length
    if (successCount > 0) {
      toast(t.value.sentToFriends(successCount))
      if (failures.length === 0) {
        emit('close')
      }
    }

    if (failures.length > 0) {
      sendError.value = t.value.couldNotSendTo(failures.join(', '))
    } else {
      message.value = ''
    }
  } catch (err) {
    console.error('sendSelected failed:', err)
    sendError.value = t.value.couldNotSend
  } finally {
    sendingTo.value = null
  }
}
</script>

<style scoped>
/* ── Tabs ── */
.share-tabs {
  display: flex;
  gap: 4px;
  margin-bottom: 16px;
  border-bottom: 0.5px solid var(--border);
}
.share-tab {
  flex: 1;
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  padding: 8px 12px 10px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--peat-light);
  cursor: pointer;
  transition: color 0.15s, border-color 0.15s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.share-tab:hover { color: var(--text-primary); }
.share-tab.active { color: var(--amber); border-bottom-color: var(--amber); }
.tab-count {
  background: var(--amber);
  color: var(--on-amber);
  font-size:0.75rem;
  border-radius: 999px;
  padding: 1px 5px;
  line-height: 1.5;
}

/* ── Tab body ── */
.tab-body { min-height: 100px; padding: 16px 20px; }
.share-desc {
  font-family: 'Inter', sans-serif;
  font-size: 0.82rem;
  color: var(--peat-light);
  margin-bottom: 1rem;
  line-height: 1.6;
}
.share-empty {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  font-style: italic;
  line-height: 1.6;
  text-align: center;
  padding: 20px 0;
}

.share-preview {
  border: 0.5px solid var(--border);
  border-radius: 10px;
  background: rgba(200, 130, 42, 0.04);
  padding: 10px 12px;
  margin-bottom: 12px;
}
.share-preview-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
}
.share-preview-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--peat-light);
}
.share-preview-count {
  font-size:0.75rem;
  color: var(--amber-light);
}
.share-preview-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size:0.75rem;
  color: var(--text-secondary);
}

.audience-presets {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.preset-btn {
  border: 0.5px solid var(--border-hi);
  background: rgba(200, 130, 42, 0.06);
  color: var(--text-secondary);
  border-radius: 999px;
  padding: 6px 10px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.15s;
}
.preset-btn:hover { border-color: var(--amber); color: var(--text-primary); }
.preset-btn.active { background: var(--amber); border-color: var(--amber); color: var(--on-amber); }
.preset-btn.ghost {
  background: transparent;
}

.privacy-toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}
.toggle-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0.5px solid var(--border);
  border-radius: 999px;
  padding: 6px 10px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.02);
}
.toggle-pill input {
  accent-color: var(--amber);
}

/* ── Recently sent strip ── */
.recent-section { margin-bottom: 14px; }
.recent-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--peat-light);
  margin-bottom: 8px;
}
.recent-strip { display: flex; gap: 10px; }
.recent-chip {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  background: none;
  border: none;
  cursor: pointer;
  padding: 0;
  transition: opacity 0.15s, transform 0.15s;
}
.recent-chip:hover:not(:disabled) { transform: translateY(-2px); }
.recent-chip.sent { opacity: 0.55; cursor: default; }
.recent-chip.sending { opacity: 0.7; }
.chip-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  font-weight: 600;
  transition: box-shadow 0.15s;
}
.recent-chip:hover:not(:disabled) .chip-avatar { box-shadow: 0 0 0 2px var(--amber); }
.chip-name {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-secondary);
  max-width: 46px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ── Search ── */
.search-wrap {
  position: relative;
  display: flex;
  align-items: center;
  margin-bottom: 10px;
}
.search-icon-inner {
  position: absolute;
  left: 10px;
  color: var(--peat-light);
  pointer-events: none;
}
.search-input {
  width: 100%;
  background: rgba(200, 130, 42, 0.04);
  border: 0.5px solid var(--border-hi);
  border-radius: 8px;
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  padding: 8px 32px;
  outline: none;
  transition: border-color 0.18s, box-shadow 0.18s;
}
.search-input:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(200,130,42,0.35); }
.search-input::placeholder { color: var(--peat-light); opacity: 0.8; }
.search-input::-webkit-search-cancel-button { display: none; }
.search-clear {
  position: absolute;
  right: 8px;
  background: none;
  border: none;
  color: var(--peat-light);
  cursor: pointer;
  display: flex;
  align-items: center;
  padding: 2px;
}
.search-clear:hover { color: var(--text-primary); }
@media (pointer: coarse) {
  .search-clear { min-width: 40px; min-height: 40px; justify-content: center; right: 2px; }
}

/* ── Friend list ── */
.follower-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 10px;
}
.follower-list--scroll {
  max-height: 200px;
  overflow-y: auto;
  padding-right: 2px;
}
.follower-list--scroll::-webkit-scrollbar { width: 3px; }
.follower-list--scroll::-webkit-scrollbar-track { background: transparent; }
.follower-list--scroll::-webkit-scrollbar-thumb { background: var(--border-hi); border-radius: 2px; }

.search-empty {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  font-style: italic;
  text-align: center;
  padding: 14px 0;
}

.follower-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: rgba(200, 130, 42, 0.05);
  border: 0.5px solid var(--border-hi);
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
  width: 100%;
  text-align: left;
}
.follower-row:hover:not(:disabled) {
  background: rgba(200, 130, 42, 0.12);
  border-color: var(--amber);
}
.follower-row.sent { opacity: 0.6; cursor: default; }
.follower-row.selected {
  background: rgba(200, 130, 42, 0.12);
  border-color: var(--amber);
}
.follower-row:disabled { cursor: default; }

.follower-avatar {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  font-weight: 600;
  flex-shrink: 0;
}
.follower-email {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.follower-action {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  color: var(--amber);
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 4px;
}
.follower-row.sent .follower-action { color: var(--success); }

/* ── Compose panel ── */
.compose-panel {
  background: rgba(200, 130, 42, 0.04);
  border: 0.5px solid var(--border-hi);
  border-radius: 10px;
  padding: 12px 14px;
  margin-bottom: 10px;
}
.compose-to {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.compose-avatar {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--amber);
  font-weight: 600;
  flex-shrink: 0;
  background: rgba(200, 130, 42, 0.12);
}
.compose-email {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-secondary);
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.compose-clear {
  background: none;
  border: none;
  color: var(--peat-light);
  cursor: pointer;
  display: flex;
  align-items: center;
  padding: 2px;
  flex-shrink: 0;
}
.compose-clear:hover { color: var(--text-primary); }

.share-message {
  width: 100%;
  box-sizing: border-box;
  background: transparent;
  border: 0.5px solid var(--border-hi);
  border-radius: 8px;
  padding: 8px 12px;
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  color: var(--text-primary);
  resize: none;
  margin-bottom: 10px;
  line-height: 1.5;
  outline: none;
  transition: border-color 0.15s;
}
.share-message::placeholder { color: var(--peat-light); }
.share-message:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(200,130,42,0.35); }

.btn-send-confirm {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 9px 14px;
  background: var(--amber);
  border: none;
  border-radius: 8px;
  color: var(--on-amber);
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
  transition: opacity 0.15s;
}
.btn-send-confirm:hover:not(:disabled) { opacity: 0.88; }
.btn-send-confirm:disabled { opacity: 0.6; cursor: default; }

/* ── Compose transition ── */
.compose-enter-active { transition: opacity 0.18s ease, transform 0.18s ease; }
.compose-leave-active { transition: opacity 0.12s ease, transform 0.12s ease; }
.compose-enter-from, .compose-leave-to { opacity: 0; transform: translateY(-6px); }

/* ── Misc ── */
.share-tip {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  margin-top: 10px;
  text-align: center;
}
</style>
