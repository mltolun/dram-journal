<template>
  <main class="profile">
    <RouterLink to="/" class="profile-back">{{ t.backToJournalBtn }}</RouterLink>

    <div v-if="loading" class="profile-state" role="status">{{ t.loading }}</div>
    <div v-else-if="!profile" class="profile-state" role="status">{{ t.profileNotPublic }}</div>

    <template v-else>
      <h1>The <span>Dram</span> Journal — {{ t.publicProfile }}</h1>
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

      <RouterLink v-if="!currentUser" class="btn-t btn-primary profile-cta" :to="{ path: '/app', query: { auth: 'register' } }">{{ t.landing.cta.btn }}</RouterLink>
    </template>
  </main>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { sb } from '../lib/supabase.js'
import { currentUser } from '../composables/useAuth.js'
import { useI18n } from '../composables/useI18n.js'
import { useNoindex } from '../composables/useNoindex.js'

useNoindex()
const route = useRoute()
const { t } = useI18n()
const loading = ref(true)
const profile = ref(null)

onMounted(async () => {
  try {
    const { data, error } = await sb.rpc('get_public_profile', { p_user_id: String(route.params.userId) })
    if (!error) profile.value = data
  } catch (e) {
    console.error('public profile load failed:', e)
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.profile { max-width: 680px; margin: 0 auto; padding: 28px 20px 64px; color: var(--text-primary); }
.profile-back { color: var(--amber-light); text-decoration: none; font-size: 0.85rem; }
.profile-state { text-align: center; color: var(--text-secondary); padding: 48px 0; }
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
@media (max-width: 560px) { .profile-stats { grid-template-columns: repeat(2, 1fr); } }
</style>
