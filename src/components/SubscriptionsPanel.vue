<template>
  <div class="subs-overlay" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.friendsFollowers" @click.self="$emit('close')">
    <div class="subs-panel">

      <div class="subs-header">
        <button class="subs-close" :aria-label="t.close" @click="$emit('close')">
          <ArrowLeftIcon :size="14" aria-hidden="true" /> {{ t.back }}
        </button>
        <div class="subs-title">{{ t.friendsFollowers }}</div>
      </div>

      <!-- Palate discovery settings -->
      <div class="subs-section taste-settings">
        <div class="subs-section-label">{{ t.tasteDiscoveryTitle }}</div>
        <p class="taste-hint">{{ t.tasteDiscoveryHint }}</p>
        <label class="taste-field-lbl" for="taste-display-name">{{ t.tasteDisplayName }}</label>
        <input
          id="taste-display-name"
          v-model="displayNameInput"
          class="taste-name-input"
          :placeholder="t.tasteDisplayNamePlaceholder"
          maxlength="40"
          autocomplete="nickname"
        />
        <div class="taste-modes" role="radiogroup" :aria-label="t.tasteDiscoveryTitle" @keydown="onModeKeydown">
          <button
            v-for="(mode, mi) in discoveryModes"
            :key="mode.value"
            type="button"
            role="radio"
            :aria-checked="modeInput === mode.value"
            :tabindex="modeInput === mode.value ? 0 : -1"
            :data-mode-index="mi"
            class="taste-mode"
            :class="{ active: modeInput === mode.value }"
            @click="modeInput = mode.value"
          >
            <strong>{{ mode.label }}</strong>
            <span>{{ mode.hint }}</span>
          </button>
        </div>
        <div class="taste-settings-row">
          <button type="button" class="follow-btn" :disabled="savingDiscovery" @click="saveDiscoverySettings">
            {{ savingDiscovery ? t.saving : t.tasteSaveDiscovery }}
          </button>
          <span v-if="discoverySuccess" class="taste-success" role="status">{{ discoverySuccess }}</span>
          <span v-if="discoveryError" class="follow-error" role="alert">{{ discoveryError }}</span>
        </div>
      </div>

      <!-- Taste twins -->
      <div class="subs-section">
        <div class="subs-section-label">{{ t.tasteTwinsTitle }}</div>
        <p class="taste-hint">{{ t.tasteTwinsSub }}</p>

        <div v-if="discoveryMode === 'private'" class="taste-cta-box">
          <p>{{ t.tastePrivateIntro }}</p>
          <button type="button" class="follow-btn" :disabled="savingDiscovery" @click="enableDiscovery">
            {{ t.tasteEnableDiscovery }}
          </button>
        </div>

        <template v-else>
          <div v-if="!evidence.enough" class="taste-cta-box">
            <strong>{{ t.tasteNotEnoughTitle }}</strong>
            <p>{{ t.tasteNotEnoughText(evidence.ratedCount, evidence.flavourCount) }}</p>
            <template v-if="unratedKnown.length">
              <p class="taste-hint">{{ t.tasteQuickRateHint }}</p>
              <div v-for="w in unratedKnown" :key="w.id" class="taste-rate-row">
                <span class="taste-rate-name">{{ w.name }}</span>
                <span class="taste-stars">
                  <button
                    v-for="n in 5" :key="n" type="button"
                    class="taste-star"
                    :aria-label="`${t.tasteRateBottle(w.name)} (${n}/5)`"
                    :title="`${n}/5`"
                    @click="quickRate(w, n)"
                  ><StarIcon :size="15" aria-hidden="true" /></button>
                </span>
              </div>
            </template>
            <button type="button" class="taste-link-btn" @click="$emit('add-bottle')">{{ t.tasteFindBottle }}</button>
          </div>

          <div v-else-if="tasteMatchesLoading" class="sub-empty" role="status">{{ t.loading }}</div>
          <div v-else-if="tasteMatchesError" class="taste-cta-box">
            <p>{{ t.tasteMatchesLoadFailed }}</p>
            <button type="button" class="taste-link-btn" @click="loadMatches">{{ t.tryAgain }}</button>
          </div>
          <div v-else-if="!visibleMatches.length" class="sub-empty">{{ t.tasteNoMatchesYet }}</div>
          <template v-else>
            <div v-if="circles.length" class="taste-circles">
              <span class="taste-circles-lbl">{{ t.tasteCircles }}:</span>
              <button type="button" class="taste-circle-chip" :class="{ active: !circleFilter }" :aria-pressed="!circleFilter" @click="circleFilter = ''">{{ t.tasteCircleAll }}</button>
              <button
                v-for="c in circles" :key="c"
                type="button" class="taste-circle-chip"
                :class="{ active: circleFilter === c }"
                :aria-pressed="circleFilter === c"
                @click="circleFilter = circleFilter === c ? '' : c"
              >{{ c }}</button>
            </div>
            <p class="taste-weekly">{{ t.tasteWeeklyNew }}</p>
            <div class="taste-cards">
              <TasteMatchCard
                v-for="m in visibleMatches"
                :key="m.user_id"
                :match="m"
                @preview="openPreview"
                @dismiss="onDismissCard"
              />
            </div>
            <div v-if="filteredMatches.length > 3" class="taste-more-row">
              <button type="button" class="taste-link-btn" @click="rotateMatches">{{ t.tasteShowMore }}</button>
              <button type="button" class="taste-link-btn" @click="loadMatches">{{ t.tasteRefresh }}</button>
            </div>
          </template>

          <template v-if="palateOpposites.length && !circleFilter">
            <div class="subs-section-label taste-opposite-lbl">{{ t.tasteOppositeTitle }}</div>
            <p class="taste-hint">{{ t.tasteOppositeSub }}</p>
            <div class="taste-cards">
              <TasteMatchCard
                :match="palateOpposites[0]"
                @preview="openPreview"
                @dismiss="onDismissCard"
              />
            </div>
          </template>
        </template>
      </div>

      <!-- Follow by email -->
      <div class="subs-section">
        <div class="subs-section-label"><SparklesIcon :size="11" class="subs-section-icon" /> {{ t.followSomeone }}</div>
        <div class="follow-form">
          <input
            id="follow-email"
            v-model="emailInput"
            type="email"
            :placeholder="t.followEmailPlaceholder"
            :aria-label="t.followEmailPlaceholder"
            autocomplete="email"
            class="follow-input"
            @keydown.enter="doFollow"
            :disabled="following"
          />
          <button class="follow-btn" @click="doFollow" :disabled="following || !emailInput.trim()" :aria-busy="following">
            {{ following ? t.sending : t.sendRequest }}
          </button>
        </div>
        <div v-if="followError" class="follow-error" role="alert">{{ followError }}</div>
        <div v-if="followSuccess" class="follow-success" role="status">{{ followSuccess }}</div>
      </div>

      <!-- Pending requests (people wanting to follow me) -->
      <div class="subs-section" v-if="pendingRequests.length">
        <div class="subs-section-label"><ClockIcon :size="12" /> {{ t.pendingRequests }}</div>
        <div class="sub-row" v-for="req in pendingRequests" :key="req.id">
          <span class="sub-person">
            <span class="sub-email" :title="req.follower_email">{{ displayLabelFor(req) }}</span>
            <span v-if="pendingPalate(req)" class="sub-match-line">
              {{ t.tasteRequestPreviewMatch }} · {{ kindTextFor(pendingPalate(req)) }} — {{ pendingMatchLine(req) }}
            </span>
            <button v-if="pendingPalate(req)" type="button" class="taste-link-btn taste-preview-inline" @click="openPreview(pendingPalate(req))">
              {{ t.tastePreviewPalate }}
            </button>
          </span>
          <div class="sub-actions">
            <button class="sub-btn sub-btn--accept" :disabled="actioning === req.id" :aria-busy="actioning === req.id" :aria-label="`${t.accept}: ${displayLabelFor(req)}`" @click="doAccept(req.id, req.follower_email, req.follower_id)">{{ actioning === req.id ? t.processing : t.accept }}</button>
            <button class="sub-btn sub-btn--remove" :disabled="actioning === req.id" :aria-busy="actioning === req.id" :aria-label="`${t.decline}: ${displayLabelFor(req)}`" @click="doDecline(req.id)">{{ t.decline }}</button>
          </div>
        </div>
      </div>

      <!-- People I follow -->
      <div class="subs-section">
        <div class="subs-section-label"><EyeIcon :size="11" class="subs-section-icon" /> {{ t.followingTitle(myFollowing.length) }}</div>
        <div v-if="myFollowing.length === 0" class="sub-empty">{{ t.notFollowingAnyone }}</div>
        <div class="sub-row" v-for="sub in myFollowing" :key="sub.id">
          <span class="sub-email" :title="sub.following_email">{{ displayLabelFor(sub, 'following') }}</span>
          <button class="sub-btn sub-btn--remove" :aria-label="`${t.unfollow}: ${displayLabelFor(sub, 'following')}`" @click="confirmRemove(sub.id, 'unfollow')">{{ t.unfollow }}</button>
        </div>
      </div>

      <!-- My followers -->
      <div class="subs-section">
        <div class="subs-section-label"><UsersIcon :size="11" class="subs-section-icon" /> {{ t.followersTitle(myFollowers.length) }}</div>
        <div v-if="myFollowers.length === 0" class="sub-empty">{{ t.noFollowers }}</div>
        <div class="sub-row" v-for="sub in myFollowers" :key="sub.id">
          <span class="sub-email" :title="sub.follower_email">{{ displayLabelFor(sub, 'follower') }}</span>
          <button class="sub-btn sub-btn--remove" :aria-label="`${t.remove}: ${displayLabelFor(sub, 'follower')}`" @click="confirmRemove(sub.id, 'remove')">{{ t.remove }}</button>
        </div>
      </div>

      <div class="subs-footer">
        {{ t.digestDisclosure }}
      </div>
    </div>
    <TastePalatePreview
      v-if="previewMatch"
      :candidate-id="previewMatch.user_id"
      :match="previewMatch"
      dismissible
      @close="previewMatch = null"
      @dismiss="onPreviewDismissed"
    />
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, computed } from 'vue'
import { ref } from 'vue'
import { GlassWater as GlassWaterIcon, Users as UsersIcon, Sparkles as SparklesIcon,
  ArrowLeft as ArrowLeftIcon, Eye as EyeIcon, Clock as ClockIcon, Star as StarIcon } from 'lucide-vue-next'
import {
  useSubscriptions,
  pendingRequests,
  myFollowing,
  myFollowers,
} from '../composables/useSubscriptions.js'
import { useI18n } from '../composables/useI18n.js'
import { useDialog } from '../composables/useDialog.js'
import { useToast } from '../composables/useToast.js'
import { useConfirm } from '../composables/useConfirm.js'
import { useWhiskies, whiskies } from '../composables/useWhiskies.js'
import { useTasteMatches } from '../composables/useTasteMatches.js'
import { currentUser } from '../composables/useAuth.js'
import TasteMatchCard from './TasteMatchCard.vue'
import TastePalatePreview from './TastePalatePreview.vue'
import {
  tasteEvidence, displayNameFromEmail, kindLabelKey, matchKind, matchReasons,
} from '../lib/tasteMatches.js'

const emit = defineEmits(['close', 'add-bottle'])

const { loadSubscriptions, requestFollowByEmail, acceptRequest, removeSubscription } = useSubscriptions()
const { updateWhisky } = useWhiskies()
const {
  tasteMatches, palateOpposites, tasteMatchesLoading, tasteMatchesError,
  discoveryMode, loadMatches, loadPalate, dismissMatch, saveDiscovery,
} = useTasteMatches()
const { t } = useI18n()
const { toast } = useToast()
const { confirmAction } = useConfirm()

const rootEl = ref(null)
useDialog(rootEl, { onClose: () => emit('close') })

const emailInput    = ref('')
const following     = ref(false)
const followError   = ref('')
const followSuccess = ref('')
const actioning     = ref(null)
let successTimer    = null

// ── Taste discovery settings ──────────────────────────────────────────────────
const displayNameInput = ref(String(currentUser.value?.user_metadata?.display_name || ''))
const modeInput = ref(discoveryMode.value)
const savingDiscovery = ref(false)
const discoveryError = ref('')
const discoverySuccess = ref('')
const rotation = ref(0)
const circleFilter = ref('')
const previewMatch = ref(null)
const pendingPalates = ref({})

const discoveryModes = computed(() => [
  { value: 'private', label: t.value.tasteModePrivate, hint: t.value.tasteModePrivateHint },
  { value: 'matches', label: t.value.tasteModeMatches, hint: t.value.tasteModeMatchesHint },
  { value: 'public', label: t.value.tasteModePublic, hint: t.value.tasteModePublicHint },
])

const evidence = computed(() => tasteEvidence(whiskies.value))
const unratedKnown = computed(() =>
  whiskies.value.filter(w => w.list !== 'trash' && !(Number(w.rating) > 0)).slice(0, 4))

const circles = computed(() => {
  const counts = {}
  for (const w of whiskies.value) {
    if ((w.list || 'journal') !== 'journal') continue
    const d = (w.distillery || '').trim()
    if (d) counts[d] = (counts[d] || 0) + 1
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d]) => d)
})

const filteredMatches = computed(() => {
  const all = tasteMatches.value.filter(m => m.kind !== 'opposite')
  if (!circleFilter.value) return all
  const cf = circleFilter.value.toLowerCase()
  return all.filter(m => (m.shared_distilleries || []).some(d => d.toLowerCase() === cf))
})

const visibleMatches = computed(() => {
  const list = filteredMatches.value
  if (list.length <= 3) return list
  const start = rotation.value % list.length
  const rotated = [...list.slice(start), ...list.slice(0, start)]
  const top = rotated.slice(0, 3)
  // Mix in one adjacent/explorer palate so recommendations don't become clones.
  const explorer = rotated.find(m => !top.includes(m) && matchKind(m) === 'explorer')
  return explorer ? [...top, explorer] : top
})

function displayLabelFor(sub, kind) {
  const email = kind === 'following' ? sub.following_email : sub.follower_email
  return displayNameFromEmail(email || sub.follower_email || sub.following_email, t.value.dramFriend) || t.value.dramFriend
}

// WAI-ARIA radiogroup: arrows move selection + focus between discovery modes.
function onModeKeydown(e) {
  if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) return
  e.preventDefault()
  const modes = discoveryModes.value
  const idx = modes.findIndex(m => m.value === modeInput.value)
  const delta = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1
  const next = modes[(idx + delta + modes.length) % modes.length]
  modeInput.value = next.value
  const el = rootEl.value?.querySelectorAll('.taste-mode')
  const nextIdx = modes.findIndex(m => m.value === next.value)
  if (el?.[nextIdx]) el[nextIdx].focus()
}

function pendingPalate(req) {
  return pendingPalates.value[req.follower_id] || null
}

function kindTextFor(match) {
  return t.value[kindLabelKey(matchKind(match))] || ''
}

function pendingMatchLine(req) {
  const m = pendingPalate(req)
  if (!m) return ''
  return matchReasons(m, t.value, 1)[0] || (m.common_rated_count ? t.value.tasteAgreeOn(m.common_rated_count) : '')
}

function openPreview(match) {
  previewMatch.value = match
}

async function onDismissCard(match) {
  if (!match?.user_id) return
  await dismissMatch(match.user_id)
  toast(t.value.tasteSeenEnough)
}

// TastePalatePreview already performed the dismissal itself.
function onPreviewDismissed() {
  toast(t.value.tasteSeenEnough)
}

function rotateMatches() {
  rotation.value += 3
}

async function quickRate(whisky, rating) {
  try {
    await updateWhisky(whisky.id, { rating })
    toast(`${whisky.name} — ★ ${rating}`)
    if (evidence.value.enough && discoveryMode.value !== 'private') loadMatches()
  } catch {
    toast('⚠ ' + t.value.actionFailed)
  }
}

async function saveDiscoverySettings() {
  savingDiscovery.value = true
  discoveryError.value = ''
  discoverySuccess.value = ''
  try {
    await saveDiscovery({ displayName: displayNameInput.value, mode: modeInput.value })
    discoverySuccess.value = t.value.tasteDiscoverySaved
    if (modeInput.value !== 'private') await loadMatches()
    else { rotation.value = 0 }
  } catch {
    discoveryError.value = t.value.actionFailed
  } finally {
    savingDiscovery.value = false
  }
}

async function enableDiscovery() {
  modeInput.value = 'matches'
  await saveDiscoverySettings()
}

onMounted(async () => {
  modeInput.value = discoveryMode.value
  await loadSubscriptions()
  const loads = []
  if (discoveryMode.value !== 'private') loads.push(loadMatches())
  for (const req of pendingRequests.value) {
    loads.push(loadPalate(req.follower_id).then(data => {
      if (data) pendingPalates.value = { ...pendingPalates.value, [req.follower_id]: data }
    }))
  }
  await Promise.allSettled(loads)
})

onBeforeUnmount(() => {
  if (successTimer) clearTimeout(successTimer)
})

function flashSuccess(msg) {
  followSuccess.value = msg
  if (successTimer) clearTimeout(successTimer)
  successTimer = setTimeout(() => { followSuccess.value = '' }, 6000)
}

async function doFollow() {
  const email = emailInput.value.trim()
  if (!email) return
  following.value = true
  followError.value = ''
  followSuccess.value = ''
  try {
    await requestFollowByEmail(email)
    flashSuccess(t.value.followRequestSent(email))
    emailInput.value = ''
  } catch (err) {
    console.error('requestFollowByEmail failed:', err)
    if (err?.message === 'SELF') followError.value = t.value.cannotFollowSelf
    else if (err?.message === 'DUPLICATE') followError.value = t.value.alreadyRequested
    else followError.value = t.value.followRequestFailed
  } finally {
    following.value = false
  }
}

async function doAccept(id, requesterEmail, requesterId) {
  actioning.value = id
  try {
    await acceptRequest(id, requesterEmail, requesterId)
    toast(t.value.requestAccepted(requesterEmail))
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

async function confirmRemove(id, kind) {
  if (!(await confirmAction({ message: kind === 'unfollow' ? t.value.confirmUnfollow : t.value.confirmRemoveFollower, confirmLabel: t.value.confirm, danger: kind !== 'unfollow' }))) return
  try {
    await removeSubscription(id)
    toast(t.value.removed)
  } catch (e) {
    console.error('removeSubscription failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  }
}
</script>

<style scoped>
.subs-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: var(--bg-modal, #1e1408);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.subs-panel {
  background: var(--bg-modal, #1e1408);
  border: none;
  border-radius: 0;
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

/* Centre content on wide screens */
.subs-panel > * {
  max-width: 680px;
  width: 100%;
  align-self: center;
  box-sizing: border-box;
}

.subs-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 0.5px solid var(--border, rgba(200,130,42,0.15));
  position: sticky;
  top: 0;
  background: var(--bg-modal, #1e1408);
  z-index: 1;
}

.subs-title {
  font-family: 'Inter', sans-serif; font-weight: 600; letter-spacing: -0.01em;
  font-size: 1rem;
  color: var(--text-primary, #F8F4EE);
}

.subs-close {
  background: none;
  border: none;
  color: var(--text-secondary);
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  padding: 6px 10px;
  border-radius: 6px;
  transition: color 0.15s, background 0.15s;
  display: flex;
  align-items: center;
  gap: 4px;
}
.subs-close-arrow { font-size: 1rem; line-height: 1; }
.subs-close:hover { color: var(--text-primary); background: rgba(200,130,42,0.07); }

.subs-section {
  padding: 18px 24px;
  border-bottom: 0.5px solid var(--border, rgba(200,130,42,0.12));
}

.subs-section-icon { display:inline; vertical-align:middle; margin-right:4px; }
.subs-section-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--amber);
  margin-bottom: 12px;
}

/* Follow form */
.follow-form {
  display: flex;
  gap: 8px;
}

.follow-input {
  flex: 1;
  background: rgba(250,245,236,0.05);
  border: 0.5px solid var(--border-hi, rgba(200,130,42,0.3));
  border-radius: 8px;
  padding: 9px 12px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-primary, #F8F4EE);
  outline: none;
  transition: border-color 0.2s;
}
.follow-input:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(200,130,42,0.35); }
.follow-input::placeholder { color: var(--peat-light); }

.follow-btn {
  background: var(--amber);
  color: var(--on-amber);
  border: none;
  border-radius: 8px;
  padding: 9px 16px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
  white-space: nowrap;
  transition: opacity 0.15s;
}
.follow-btn:disabled { opacity: 0.5; cursor: default; }
.follow-btn:not(:disabled):hover { opacity: 0.85; }

.follow-error   { font-family: 'JetBrains Mono', monospace; font-size:0.75rem; color: var(--danger); margin-top: 8px; }
.follow-success { font-family: 'JetBrains Mono', monospace; font-size:0.75rem; color: var(--success); margin-top: 8px; }

/* Rows */
.sub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 0.5px solid var(--border, rgba(200,130,42,0.08));
}
.sub-row:last-child { border-bottom: none; }

.sub-email {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-secondary, #C0A882);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sub-empty {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  font-style: italic;
}

.sub-actions { display: flex; gap: 6px; flex-shrink: 0; }

.sub-btn {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border: 0.5px solid;
  border-radius: 6px;
  padding: 5px 10px;
  cursor: pointer;
  transition: opacity 0.15s;
  white-space: nowrap;
  background: none;
}
.sub-btn--accept { border-color: var(--success); color: var(--success-soft); }
.sub-btn--accept:hover { background: rgba(29,158,117,0.1); }
.sub-btn--remove { border-color: var(--danger); color: var(--danger); }
.sub-btn--remove:hover { background: var(--danger-soft); }

.subs-footer {
  padding: 16px 24px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  line-height: 1.5;
  text-align: center;
  font-style: italic;
}

/* ── Taste twins ── */
.taste-hint { margin: 0 0 12px; color: var(--text-secondary); font-size: 0.82rem; line-height: 1.5; }
.taste-settings .taste-hint { margin-bottom: 10px; }
.taste-field-lbl { display: block; font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 6px; }
.taste-name-input {
  width: 100%; box-sizing: border-box; margin-bottom: 12px;
  background: rgba(250,245,236,0.05); border: 0.5px solid var(--border-hi);
  border-radius: 8px; padding: 9px 12px; font: inherit; font-size: 0.85rem;
  color: var(--text-primary); outline: none;
}
.taste-name-input:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(200,130,42,0.35); }
.taste-modes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
.taste-mode {
  text-align: left; cursor: pointer; border-radius: 10px; padding: 10px;
  border: 0.5px solid var(--border); background: none; color: var(--text-secondary);
  display: flex; flex-direction: column; gap: 4px; font: inherit;
}
.taste-mode strong { color: var(--text-primary); font-size: 0.82rem; }
.taste-mode span { font-size: 0.72rem; line-height: 1.4; }
.taste-mode.active { border-color: var(--amber); background: rgba(200,130,42,0.12); }
.taste-settings-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.taste-success { font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; color: var(--success); }
.taste-cta-box {
  border: 0.5px dashed var(--border-hi); border-radius: 12px; padding: 14px;
  color: var(--text-secondary); font-size: 0.85rem; line-height: 1.55;
}
.taste-cta-box p { margin: 0 0 10px; }
.taste-rate-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 0.5px solid var(--border); }
.taste-rate-name { font-size: 0.85rem; color: var(--text-primary); }
.taste-stars { display: inline-flex; gap: 2px; }
.taste-star { background: none; border: none; color: var(--peat-light); cursor: pointer; padding: 6px; line-height: 1; }
.taste-star:hover, .taste-star:focus-visible { color: var(--amber-light); }
@media (pointer: coarse) {
  .taste-star { min-width: 40px; min-height: 40px; display: inline-flex; align-items: center; justify-content: center; }
  .taste-circle-chip, .taste-mode, .sub-btn { min-height: 40px; }
}
.taste-cards { display: flex; flex-direction: column; gap: 10px; }
.taste-circles { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 8px; }
.taste-circles-lbl { font-family: 'JetBrains Mono', monospace; font-size: 0.7rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--peat-light); }
.taste-circle-chip { font: inherit; font-size: 0.75rem; cursor: pointer; padding: 5px 11px; border-radius: 999px; border: 0.5px solid var(--border); background: none; color: var(--text-secondary); }
.taste-circle-chip.active { border-color: var(--amber); color: var(--amber-light); background: rgba(200,130,42,0.12); }
.taste-weekly { font-family: 'JetBrains Mono', monospace; font-size: 0.7rem; color: var(--peat-light); margin: 2px 0 10px; }
.taste-more-row { display: flex; gap: 14px; margin-top: 10px; }
.taste-link-btn { background: none; border: none; color: var(--amber-light); cursor: pointer; font: inherit; font-size: 0.82rem; padding: 4px 0; text-decoration: underline; text-underline-offset: 3px; }
.taste-opposite-lbl { margin-top: 22px; }
.sub-person { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.sub-match-line { font-size: 0.75rem; color: var(--amber-light); line-height: 1.4; }
.taste-preview-inline { align-self: flex-start; font-size: 0.75rem; }
@media (max-width: 560px) { .taste-modes { grid-template-columns: 1fr; } }
</style>
