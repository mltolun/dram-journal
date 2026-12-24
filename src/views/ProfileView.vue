<template>
  <main class="profile">
    <RouterLink to="/" class="profile-back">{{ t.backToJournalBtn }}</RouterLink>

    <div v-if="loading" class="profile-state" role="status">{{ t.loading }}</div>
    <div v-else-if="loadError" class="profile-state" role="alert">
      {{ t.loadFailed }}
      <button type="button" class="profile-retry" @click="load">{{ t.tryAgain }}</button>
    </div>
    <div v-else-if="!profile" class="profile-state" role="status">{{ t.profileNotPublic }}</div>

    <template v-else>
      <h1>The <span>Dram</span> Journal — {{ profile.display_name || t.publicProfile }}</h1>
      <div v-if="currentUser && String(currentUser.id) !== String(route.params.userId)" class="profile-follow-row">
        <button
          v-if="relationship === 'accepted'"
          type="button" class="profile-follow-btn profile-follow-btn--done" disabled
        >{{ t.tasteFollowing }}</button>
        <button
          v-else-if="relationship === 'pending_outgoing'"
          type="button" class="profile-follow-btn profile-follow-btn--done" disabled
        >{{ t.tasteRequestSentLabel }}</button>
        <button
          v-else-if="relationship === 'pending_incoming'"
          type="button" class="profile-follow-btn"
          :disabled="followingBusy"
          @click="doAccept"
        >{{ t.accept }}</button>
        <button
          v-else
          type="button" class="profile-follow-btn"
          :disabled="followingBusy"
          @click="doFollow"
        >{{ followingBusy ? t.sending : (relationship === 'follower' ? t.tasteFollowBack : t.tasteFollow) }}</button>
      </div>
      <section v-if="profile.flavour_profile" class="profile-section profile-wheel">
        <h2>{{ t.tasteTheirPalate }}</h2>
        <FlavorWheel :profile="profile.flavour_profile" />
      </section>
      <div class="profile-stats">
        <div class="profile-stat"><div class="profile-num">{{ profile.dram_count }}</div><div class="profile-lbl">{{ t.profileDrams }}</div></div>
        <div class="profile-stat"><div class="profile-num">{{ profile.journal_count }}</div><div class="profile-lbl">{{ t.profileBottles }}</div></div>
        <div class="profile-stat"><div class="profile-num">{{ profile.country_count }}</div><div class="profile-lbl">{{ t.profileCountries }}</div></div>
        <div class="profile-stat"><div class="profile-num">{{ profile.wishlist_count }}</div><div class="profile-lbl">{{ t.profileWishlist }}</div></div>
      </div>

      <section v-if="profile.passport?.length" class="profile-section">
        <h2>{{ t.statsPassport }}</h2>
        <div v-for="p in profile.passport" :key="p.country" class="passport-row">
          <span class="passport-country">{{ p.country }}</span>
          <span class="passport-bar-wrap"><span class="passport-bar" :style="{ width: (p.count / profile.passport[0].count * 100) + '%' }"></span></span>
          <span class="passport-count">{{ p.count }}</span>
        </div>
      </section>

      <section v-if="profile.badges?.length" class="profile-section">
        <h2>{{ t.statsBadges }}</h2>
        <div class="profile-badges">
          <span v-for="b in profile.badges" :key="b" class="profile-badge">{{ t.badges?.[b]?.name || b }}</span>
        </div>
      </section>

      <RouterLink v-if="!currentUser" class="btn-t btn-primary profile-cta" :to="{ path: '/app', query: { auth: 'register', returnTo: route.fullPath } }">{{ t.landing.cta.btn }}</RouterLink>
    </template>
  </main>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { sb } from '../lib/supabase.js'
import { currentUser, useAuth } from '../composables/useAuth.js'
import { useI18n } from '../composables/useI18n.js'
import { useNoindex } from '../composables/useNoindex.js'
import { useSubscriptions, relationshipStatus, pendingRequests } from '../composables/useSubscriptions.js'
import { useToast } from '../composables/useToast.js'
import FlavorWheel from '../components/FlavorWheel.vue'
import { withTimeout } from '../lib/withTimeout.js'

useNoindex()
const route = useRoute()
const { t } = useI18n()
const { getSession } = useAuth()
const loading = ref(true)
const loadError = ref(false)
const profile = ref(null)
const { toast } = useToast()
const { loadSubscriptions, requestFollowById, acceptRequest } = useSubscriptions()
const followingBusy = ref(false)
const justSent = ref(false)
const relationship = computed(() => {
  if (justSent.value) return 'pending_outgoing'
  return relationshipStatus(String(route.params.userId))
})
const incomingRequest = computed(() =>
  pendingRequests.value.find(r => r.follower_id === String(route.params.userId)) || null
)

async function doFollow() {
  if (followingBusy.value) return
  followingBusy.value = true
  try {
    await requestFollowById(String(route.params.userId))
    justSent.value = true
    toast(t.value.tasteFollowFromMatch(profile.value?.display_name || ''))
  } catch (e) {
    toast(e?.message === 'DUPLICATE' ? t.value.alreadyRequested : t.value.tasteFollowFailed)
    if (e?.message === 'DUPLICATE') justSent.value = true
  } finally {
    followingBusy.value = false
  }
}

async function doAccept() {
  if (followingBusy.value || !incomingRequest.value) return
  followingBusy.value = true
  try {
    await acceptRequest(incomingRequest.value.id, currentUser.value?.email || null, incomingRequest.value.follower_id)
    toast(t.value.tasteFollowAccepted || t.value.tasteFollowing)
  } catch (e) {
    console.error('accept follow failed:', e)
    toast('⚠ ' + t.value.actionFailed)
  } finally {
    followingBusy.value = false
  }
}

async function load() {
  loading.value = true
  loadError.value = false
  try {
    // A cold direct link has no in-memory user yet — restore the session so
    // signed-in visitors still get the follow row instead of the register CTA.
    if (!currentUser.value) await getSession()
    const { data, error } = await withTimeout(sb.rpc('get_public_profile', { p_user_id: String(route.params.userId) }), 15000)
    if (error) throw error
    profile.value = data
    if (currentUser.value) await loadSubscriptions()
  } catch (e) {
    console.error('public profile load failed:', e)
    loadError.value = true
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.profile { max-width: 680px; margin: 0 auto; padding: 28px 20px 64px; color: var(--text-primary); }
.profile-back { color: var(--amber-light); text-decoration: none; font-size: 0.85rem; }
.profile-state { text-align: center; color: var(--text-secondary); padding: 48px 0; display: flex; flex-direction: column; gap: 12px; align-items: center; }
.profile-retry { padding: 8px 18px; background: transparent; color: var(--text-primary); border: 0.5px solid var(--border-hi); border-radius: 8px; font: inherit; font-size: 0.8rem; cursor: pointer; }
.profile h1 { font-size: 1.6rem; letter-spacing: -0.02em; margin: 18px 0 24px; text-align: center; }
.profile h1 span { color: var(--amber-light); }
.profile-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 32px; }
.profile-stat { text-align: center; border: 0.5px solid var(--border); border-radius: var(--radius-md, 12px); padding: 14px 6px; }
.profile-num { font-family: 'JetBrains Mono', monospace; font-size: 1.3rem; color: var(--amber-light); }
.profile-lbl { font-size: 0.72rem; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.06em; margin-top: 4px; }
.profile-section { margin-bottom: 28px; }
.profile-section h2 { font-size: 1rem; margin-bottom: 12px; }
.passport-row { display: flex; align-items: center; gap: 10px; margin-bottom: 7px; }
.passport-country { width: 130px; flex-shrink: 0; font-size: 0.85rem; }
.passport-bar-wrap { flex: 1; height: 5px; border-radius: 3px; background: var(--bg-bar-track); overflow: hidden; }
.passport-bar { display: block; height: 100%; background: var(--amber); }
.passport-count { font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; color: var(--text-secondary); width: 24px; text-align: right; }
.profile-badges { display: flex; flex-wrap: wrap; gap: 8px; }
.profile-badge { border: 0.5px solid var(--border-hi); color: var(--amber-light); border-radius: 999px; padding: 4px 12px; font-size: 0.8rem; }
.profile-cta { display: inline-flex; text-decoration: none; margin-top: 8px; }
.profile-follow-row { display: flex; justify-content: center; margin-bottom: 22px; }
.profile-follow-btn { font: inherit; font-size: 0.85rem; font-weight: 600; cursor: pointer; padding: 9px 18px; border-radius: 999px; border: 0.5px solid var(--amber); background: var(--amber); color: var(--on-amber); }
.profile-follow-btn:disabled { opacity: 0.55; cursor: default; }
.profile-follow-btn--done { background: none; color: var(--success); border-color: var(--success); }
.profile-wheel { display: flex; flex-direction: column; align-items: center; }
@media (max-width: 560px) { .profile-stats { grid-template-columns: repeat(2, 1fr); } }
@media (pointer: coarse) {
  .profile-back { display: inline-flex; align-items: center; min-height: 40px; padding: 0 4px; }
}
</style>
