<template>
  <article class="tm-card" :class="`tm-card--${kind}`">
    <div class="tm-avatar" aria-hidden="true">{{ initials(display) }}</div>
    <div class="tm-body">
      <div class="tm-top">
        <span class="tm-name">{{ display }}</span>
        <span class="tm-kind">{{ kindText }}</span>
        <button
          v-if="showDismiss"
          type="button"
          class="tm-dismiss"
          :aria-label="`${t.tasteDismiss}: ${display}`"
          :title="t.tasteDismiss"
          @click="$emit('dismiss', match)"
        ><XIcon :size="13" aria-hidden="true" /></button>
      </div>
      <ul v-if="reasons.length" class="tm-reasons">
        <li v-for="(r, i) in reasons" :key="i">{{ r }}</li>
      </ul>
      <div class="tm-meta">
        <span v-if="match.common_rated_count">{{ t.tasteAgreeOn(match.common_rated_count) }}</span>
        <span v-if="match.shared_wishlist_count"> · {{ t.tasteReasonWishlist(match.shared_wishlist_count) }}</span>
        <span v-if="match.their_rating"> · {{ t.tasteTheirRating(match.their_rating) }}</span>
      </div>
      <div class="tm-actions">
        <button type="button" class="tm-btn tm-btn--ghost" @click="$emit('preview', match)">{{ t.tastePreviewPalate }}</button>
        <button
          v-if="relationship === 'accepted'"
          type="button"
          class="tm-btn tm-btn--done" disabled
        >{{ t.tasteFollowing }}</button>
        <button
          v-else-if="relationship === 'pending_outgoing'"
          type="button"
          class="tm-btn tm-btn--done" disabled
        >{{ t.tasteRequestSentLabel }}</button>
        <button
          v-else
          type="button"
          class="tm-btn tm-btn--primary"
          :disabled="sending"
          :aria-busy="sending"
          @click="doFollow"
        >{{ sending ? t.sending : t.tasteFollow }}</button>
      </div>
    </div>
  </article>
</template>

<script setup>
import { ref, computed } from 'vue'
import { X as XIcon } from 'lucide-vue-next'
import { useI18n } from '../composables/useI18n.js'
import { useToast } from '../composables/useToast.js'
import { useSubscriptions, relationshipStatus } from '../composables/useSubscriptions.js'
import { displayLabel, initials, kindLabelKey, matchKind, matchReasons } from '../lib/tasteMatches.js'

const props = defineProps({
  match: { type: Object, required: true },
  showDismiss: { type: Boolean, default: true },
})
const emit = defineEmits(['preview', 'dismiss', 'followed'])

const { t } = useI18n()
const { toast } = useToast()
const { requestFollowById } = useSubscriptions()
const sending = ref(false)
const justSent = ref(false)

const display = computed(() => displayLabel(props.match, t.value.dramFriend))
const kind = computed(() => matchKind(props.match))
const kindText = computed(() => t.value[kindLabelKey(kind.value)] || kind.value)
const reasons = computed(() => matchReasons(props.match, t.value))
const relationship = computed(() => {
  if (justSent.value) return 'pending_outgoing'
  const live = relationshipStatus(props.match.user_id)
  if (live !== 'none') return live
  return props.match.relationship && props.match.relationship !== 'none' ? props.match.relationship : 'none'
})

async function doFollow() {
  if (sending.value) return
  sending.value = true
  try {
    await requestFollowById(props.match.user_id, props.match)
    justSent.value = true
    toast(t.value.tasteFollowFromMatch(display.value))
    emit('followed', props.match)
  } catch (e) {
    toast(e?.message === 'DUPLICATE' ? t.value.alreadyRequested : t.value.tasteFollowFailed)
    if (e?.message === 'DUPLICATE') justSent.value = true
  } finally {
    sending.value = false
  }
}
</script>

<style scoped>
.tm-card {
  display: flex; gap: 12px; padding: 14px;
  border: 0.5px solid var(--border-hi); border-radius: 14px;
  background: rgba(200, 130, 42, 0.06);
}
.tm-card--twin { border-color: var(--amber); background: rgba(200, 130, 42, 0.12); }
.tm-avatar {
  flex: 0 0 auto; width: 42px; height: 42px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  background: rgba(200, 130, 42, 0.18); border: 0.5px solid var(--border-hi);
  color: var(--amber-light); font-family: 'JetBrains Mono', monospace; font-weight: 600;
}
.tm-body { flex: 1; min-width: 0; }
.tm-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.tm-name { font-weight: 600; color: var(--text-primary); }
.tm-kind {
  font-family: 'JetBrains Mono', monospace; font-size: 0.68rem; letter-spacing: 0.06em;
  text-transform: uppercase; color: var(--amber-light);
  border: 0.5px solid var(--border-hi); border-radius: 999px; padding: 2px 8px;
  background: rgba(200, 130, 42, 0.12);
}
.tm-dismiss { margin-left: auto; background: none; border: none; color: var(--peat-light); cursor: pointer; padding: 4px; display: inline-flex; align-items: center; justify-content: center; }
.tm-dismiss:hover { color: var(--text-primary); }
@media (pointer: coarse) {
  .tm-dismiss { min-width: 40px; min-height: 40px; }
  .tm-btn { min-height: 40px; }
}
.tm-reasons { margin: 8px 0 4px; padding-left: 16px; color: var(--text-secondary); font-size: 0.82rem; line-height: 1.5; }
.tm-meta { font-size: 0.75rem; color: var(--peat-light); margin: 4px 0 10px; }
.tm-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.tm-btn {
  font: inherit; font-size: 0.78rem; font-weight: 600; cursor: pointer;
  padding: 7px 14px; border-radius: 999px; border: 0.5px solid var(--border-hi);
  background: none; color: var(--text-primary);
}
.tm-btn--primary { background: var(--amber); border-color: var(--amber); color: var(--on-amber); }
.tm-btn--primary:hover:not(:disabled) { opacity: 0.88; }
.tm-btn:disabled { opacity: 0.55; cursor: default; }
.tm-btn--done { color: var(--success); border-color: var(--success); }
.tm-btn--ghost:hover { border-color: var(--amber); color: var(--amber-light); }
</style>
