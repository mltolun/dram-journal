<template>
  <Teleport to="body">
    <div class="pp-backdrop" ref="rootEl" role="dialog" aria-modal="true" :aria-label="detail ? display : t.tastePreviewPalate" @click.self="$emit('close')">
      <div class="pp-panel">
        <div class="pp-header">
          <button type="button" class="pp-back" @click="$emit('close')"><ArrowLeftIcon :size="14" /> {{ t.back }}</button>
          <span class="pp-kind" v-if="detail">{{ kindText }}</span>
        </div>

        <div v-if="loading" class="pp-state" role="status">{{ t.loading }}</div>
        <div v-else-if="!detail" class="pp-state" role="alert">{{ t.tastePreviewUnavailable }}</div>

        <template v-else>
          <div class="pp-title-row">
            <div class="pp-avatar" aria-hidden="true">{{ initials(display) }}</div>
            <div>
              <h2 class="pp-name">{{ display }}</h2>
              <p class="pp-stats">{{ t.tasteProfileStats(detail.journal_count || 0, detail.dram_count || 0, detail.wishlist_count || 0) }}</p>
            </div>
          </div>

          <ul v-if="reasons.length" class="pp-reasons">
            <li v-for="(r, i) in reasons" :key="i">{{ r }}</li>
          </ul>

          <section v-if="hasWheels" class="pp-wheels">
            <figure>
              <figcaption>{{ t.tasteYourPalate }}</figcaption>
              <FlavorWheel :profile="detail.my_flavour_profile" />
            </figure>
            <figure>
              <figcaption>{{ t.tasteTheirPalate }}</figcaption>
              <FlavorWheel :profile="detail.flavour_profile" />
            </figure>
          </section>

          <section v-if="detail.shared_loved_names?.length" class="pp-section">
            <h3>{{ t.tasteSharedLoved }}</h3>
            <div class="pp-chips">
              <span v-for="n in detail.shared_loved_names" :key="n" class="pp-chip pp-chip--love">{{ n }}</span>
            </div>
          </section>

          <section v-if="detail.disagreements?.length" class="pp-section">
            <h3>{{ t.tasteWhereYouSplit }}</h3>
            <p class="pp-note">{{ t.tasteDisagreement(joinNames(detail.disagreements, t.andWord)) }}</p>
            <div class="pp-chips">
              <span v-for="n in detail.disagreements" :key="n" class="pp-chip">{{ n }}</span>
            </div>
          </section>

          <section v-if="splits.length" class="pp-section">
            <h3>{{ t.tasteFlavourSplit }}</h3>
            <div class="pp-chips">
              <span v-for="a in splits" :key="a" class="pp-chip">{{ t.attrs[a] }}</span>
            </div>
          </section>

          <section v-if="detail.shared_wishlist_names?.length" class="pp-section">
            <h3>{{ t.tasteSharedWishlist }}</h3>
            <div class="pp-chips">
              <span v-for="n in detail.shared_wishlist_names" :key="n" class="pp-chip">{{ n }}</span>
            </div>
          </section>

          <section v-if="detail.top_distilleries?.length" class="pp-section">
            <h3>{{ t.tasteTopDistilleries }}</h3>
            <div class="pp-bars">
              <div v-for="d in detail.top_distilleries" :key="d.distillery" class="pp-bar-row">
                <span class="pp-bar-lbl">{{ d.distillery }}</span>
                <span class="pp-bar-track"><span class="pp-bar-fill" :style="{ width: barWidth(d.count) }" /></span>
                <span class="pp-bar-val">{{ d.count }}</span>
              </div>
            </div>
          </section>

          <section v-if="detail.passport?.length" class="pp-section">
            <h3>{{ t.statsPassport }}</h3>
            <div class="pp-bars">
              <div v-for="p in detail.passport" :key="p.country" class="pp-bar-row">
                <span class="pp-bar-lbl">{{ p.country }}</span>
                <span class="pp-bar-track"><span class="pp-bar-fill" :style="{ width: barWidth(p.count) }" /></span>
                <span class="pp-bar-val">{{ p.count }}</span>
              </div>
            </div>
          </section>

          <section v-if="detail.badges?.length" class="pp-section">
            <h3>{{ t.tasteBadges }}</h3>
            <div class="pp-chips">
              <span v-for="b in detail.badges" :key="b" class="pp-chip">{{ t.badges?.[b]?.name || b }}</span>
            </div>
          </section>

          <section v-if="detail.recent_activity?.length" class="pp-section">
            <h3>{{ t.tasteRecentActivity }}</h3>
            <ul class="pp-recent">
              <li v-for="(r, i) in detail.recent_activity" :key="i">
                <span>{{ r.whisky_name }}</span>
                <span v-if="r.rating" class="pp-rating">★ {{ r.rating }}</span>
              </li>
            </ul>
          </section>

          <div class="pp-actions">
            <button
              v-if="relationship === 'pending_incoming'"
              type="button" class="pp-btn pp-btn--primary" :disabled="busy" :aria-busy="busy" @click="doAccept"
            >{{ busy ? t.processing : t.accept }}</button>
            <button
              v-else-if="relationship === 'accepted'"
              type="button" class="pp-btn pp-btn--done" disabled
            >{{ t.tasteFollowing }}</button>
            <button
              v-else-if="relationship === 'pending_outgoing'"
              type="button" class="pp-btn pp-btn--done" disabled
            >{{ t.tasteRequestSentLabel }}</button>
            <button
              v-else
              type="button" class="pp-btn pp-btn--primary" :disabled="busy" :aria-busy="busy" @click="doFollow"
            >{{ busy ? t.sending : t.tasteFollow }}</button>
            <button v-if="dismissible" type="button" class="pp-btn pp-btn--ghost" :disabled="busy" :aria-busy="busy" @click="doDismiss">{{ t.tasteDismiss }}</button>
            <button type="button" class="pp-btn pp-btn--ghost" @click="$emit('close')">{{ t.close }}</button>
          </div>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ArrowLeft as ArrowLeftIcon } from 'lucide-vue-next'
import { useI18n } from '../composables/useI18n.js'
import { useToast } from '../composables/useToast.js'
import { useDialog } from '../composables/useDialog.js'
import { useSubscriptions, pendingRequests, relationshipStatus } from '../composables/useSubscriptions.js'
import { useTasteMatches } from '../composables/useTasteMatches.js'
import { displayLabel, initials, joinNames, kindLabelKey, matchKind, matchReasons, flavourSplits } from '../lib/tasteMatches.js'
import FlavorWheel from './FlavorWheel.vue'

const props = defineProps({
  candidateId: { type: String, required: true },
  match: { type: Object, default: null },
  dismissible: { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'dismiss', 'accepted', 'followed'])

const { t } = useI18n()
const { toast } = useToast()
const { loadPalate, dismissMatch } = useTasteMatches()
const { requestFollowById, acceptRequest } = useSubscriptions()

const rootEl = ref(null)
useDialog(rootEl, { onClose: () => emit('close') })

const detail = ref(props.match || null)
const loading = ref(!props.match)
const busy = ref(false)
const justSent = ref(false)
const justAccepted = ref(false)

const display = computed(() => displayLabel(detail.value, t.value.dramFriend))
const kind = computed(() => matchKind(detail.value))
const kindText = computed(() => t.value[kindLabelKey(kind.value)] || kind.value)
const reasons = computed(() => matchReasons(detail.value, t.value, 4))
const splits = computed(() => flavourSplits(detail.value?.my_flavour_profile, detail.value?.flavour_profile))
const hasWheels = computed(() => {
  const d = detail.value
  return d && ((d.my_flavour_profile?.scored_count ?? d.my_flavour_profile?.count ?? 0) >= 1
    || (d.flavour_profile?.scored_count ?? d.flavour_profile?.count ?? 0) >= 1)
})
const relationship = computed(() => {
  if (justAccepted.value) return 'accepted'
  if (justSent.value) return 'pending_outgoing'
  const live = relationshipStatus(props.candidateId)
  if (live !== 'none') return live
  const rel = detail.value?.relationship
  return rel && rel !== 'none' ? rel : 'none'
})

function barWidth(count) {
  const max = Math.max(1, ...(detail.value?.passport || []).map(p => p.count || 0), ...(detail.value?.top_distilleries || []).map(d => d.count || 0))
  return `${Math.round(((count || 0) / max) * 100)}%`
}

onMounted(async () => {
  if (props.match?.passport && props.match?.flavour_profile) return
  const data = await loadPalate(props.candidateId)
  if (data) detail.value = data
  loading.value = false
})

async function doFollow() {
  if (busy.value) return
  busy.value = true
  try {
    await requestFollowById(props.candidateId, detail.value)
    justSent.value = true
    toast(t.value.tasteFollowFromMatch(display.value))
    emit('followed', detail.value)
  } catch (e) {
    toast(e?.message === 'DUPLICATE' ? t.value.alreadyRequested : t.value.tasteFollowFailed)
    if (e?.message === 'DUPLICATE') justSent.value = true
  } finally { busy.value = false }
}

async function doAccept() {
  if (busy.value) return
  const req = pendingRequests.value.find(r => r.follower_id === props.candidateId)
  if (!req) return
  busy.value = true
  try {
    await acceptRequest(req.id, req.follower_email, req.follower_id)
    justAccepted.value = true
    toast(t.value.requestAccepted(req.follower_email || display.value))
    emit('accepted', detail.value)
  } catch {
    toast('⚠ ' + t.value.actionFailed)
  } finally { busy.value = false }
}

async function doDismiss() {
  if (busy.value) return
  busy.value = true
  try {
    await dismissMatch(props.candidateId)
    emit('dismiss', detail.value)
    emit('close')
  } catch (e) {
    console.error('dismiss match failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.pp-backdrop {
  position: fixed; inset: 0; z-index: 3000;
  background: rgba(0, 0, 0, 0.62);
  display: flex; align-items: flex-start; justify-content: center;
  overflow-y: auto; padding: 20px 12px 40px;
}
.pp-panel {
  width: min(560px, 100%); background: var(--bg-modal, #1e1408);
  border: 0.5px solid var(--border-hi); border-radius: 18px;
  padding: 18px 20px 22px; color: var(--text-primary);
}
.pp-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.pp-back { background: none; border: none; color: var(--amber-light); cursor: pointer; font: inherit; font-size: 0.85rem; display: inline-flex; gap: 4px; align-items: center; padding: 4px 0; }
.pp-kind { font-family: 'JetBrains Mono', monospace; font-size: 0.7rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--amber-light); border: 0.5px solid var(--border-hi); border-radius: 999px; padding: 3px 10px; background: rgba(200,130,42,0.12); }
.pp-state { padding: 36px 10px; text-align: center; color: var(--text-secondary); }
.pp-title-row { display: flex; gap: 14px; align-items: center; margin-bottom: 12px; }
.pp-avatar { width: 52px; height: 52px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: rgba(200,130,42,0.18); border: 0.5px solid var(--border-hi); color: var(--amber-light); font-family: 'JetBrains Mono', monospace; font-weight: 600; font-size: 1.1rem; }
.pp-name { margin: 0; font-size: 1.25rem; letter-spacing: -0.01em; }
.pp-stats { margin: 4px 0 0; color: var(--peat-light); font-size: 0.8rem; }
.pp-reasons { margin: 0 0 14px; padding-left: 18px; color: var(--text-secondary); line-height: 1.55; font-size: 0.88rem; }
.pp-wheels { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 6px; }
.pp-wheels figure { margin: 0; }
.pp-wheels figcaption { text-align: center; font-family: 'JetBrains Mono', monospace; font-size: 0.7rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--peat-light); margin-bottom: 4px; }
.pp-section { margin-top: 18px; }
.pp-section h3 { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; letter-spacing: 0.1em; text-transform: uppercase; color: var(--amber); margin: 0 0 10px; }
.pp-note { color: var(--text-secondary); font-size: 0.85rem; margin: 0 0 8px; }
.pp-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.pp-chip { font-size: 0.78rem; padding: 4px 10px; border-radius: 999px; border: 0.5px solid var(--border-hi); color: var(--text-secondary); }
.pp-chip--love { color: var(--amber-light); background: rgba(200,130,42,0.12); }
.pp-bars { display: flex; flex-direction: column; gap: 6px; }
.pp-bar-row { display: grid; grid-template-columns: 110px 1fr 28px; gap: 10px; align-items: center; font-size: 0.8rem; }
.pp-bar-lbl { color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-bar-track { height: 5px; border-radius: 99px; background: var(--border); overflow: hidden; }
.pp-bar-fill { display: block; height: 100%; background: var(--amber); border-radius: 99px; }
.pp-bar-val { text-align: right; font-family: 'JetBrains Mono', monospace; color: var(--amber-light); }
.pp-recent { list-style: none; margin: 0; padding: 0; }
.pp-recent li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 0.5px solid var(--border); font-size: 0.88rem; }
.pp-rating { color: var(--amber-light); font-family: 'JetBrains Mono', monospace; }
.pp-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 22px; }
.pp-btn { font: inherit; font-size: 0.82rem; font-weight: 600; cursor: pointer; padding: 9px 16px; border-radius: 999px; border: 0.5px solid var(--border-hi); background: none; color: var(--text-primary); }
.pp-btn--primary { background: var(--amber); border-color: var(--amber); color: var(--on-amber); }
.pp-btn:disabled { opacity: 0.55; cursor: default; }
.pp-btn--done { color: var(--success); border-color: var(--success); }
.pp-btn--ghost:hover { border-color: var(--amber); color: var(--amber-light); }
</style>
