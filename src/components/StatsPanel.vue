<template>
  <div class="stats-overlay" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.statsTitle" @click.self="$emit('close')">
    <div class="stats-panel">

      <div class="stats-header">
        <button class="stats-close" :aria-label="t.close" @click="$emit('close')">
          <ArrowLeftIcon :size="14" aria-hidden="true" /> {{ t.back }}
        </button>
        <div class="stats-title">{{ t.statsTitle }}</div>
      </div>

      <div v-if="syncStatus === 'loading' || syncStatus === 'saving'" class="stats-syncing" role="status">{{ t.syncingStats }}</div>

      <!-- Summary row -->
      <div class="summary-row">
        <div class="summary-stat">
          <div class="summary-num">{{ journal.length }}</div>
          <div class="summary-lbl">{{ t.statsDrams }}</div>
        </div>
        <div class="summary-divider"></div>
        <div class="summary-stat">
          <div class="summary-num">{{ passport.length }}</div>
          <div class="summary-lbl">{{ t.statsCountries }}</div>
        </div>
        <div class="summary-divider"></div>
        <div class="summary-stat">
          <div class="summary-num">{{ earnedCount }}<span class="summary-denom">/{{ badges.length }}</span></div>
          <div class="summary-lbl">{{ t.statsBadges }}</div>
        </div>
      </div>

      <!-- My Rankings -->
      <div class="stats-section">
        <div class="stats-section-label">{{ t.statsRankings }}</div>
        <div class="stats-section-sub">{{ t.statsRankingsSub }}</div>
        <div class="rankings-summary">
          <div class="ranking-stat">
            <div class="ranking-num">{{ ratedCount }}</div>
            <div class="ranking-lbl">{{ t.statsRated }}</div>
          </div>
          <div class="ranking-stat">
            <div class="ranking-num">{{ avgRating }}</div>
            <div class="ranking-lbl">{{ t.statsAvgScore }}</div>
          </div>
          <div class="ranking-stat">
            <div class="ranking-num">{{ topCountry }}</div>
            <div class="ranking-lbl">{{ t.statsTopRegion }}</div>
          </div>
        </div>
      </div>

      <!-- Monthly quest -->
      <div class="stats-section" v-if="quest">
        <div class="stats-section-label">{{ t.questTitle }}</div>
        <div class="quest-card" :class="{ done: quest.done }">
          <div class="quest-text">{{ t[quest.id]?.(quest.current, quest.target) ?? '' }}</div>
          <div class="badge-progress" role="progressbar" :aria-valuenow="quest.current" aria-valuemin="0" :aria-valuemax="quest.target" :aria-label="t.questTitle">
            <div class="badge-progress-track"><div class="badge-progress-fill" :style="{ width: (quest.target ? quest.current / quest.target * 100 : 0) + '%' }"></div></div>
            <div class="badge-progress-text">{{ quest.current }}/{{ quest.target }}</div>
          </div>
        </div>
      </div>

      <!-- Achievements -->
      <div class="stats-section">
        <div class="stats-section-label">{{ t.statsAchievements }}</div>
        <div class="badge-grid">
          <div
            v-for="b in badges"
            :key="b.id"
            class="badge-card"
            :class="{ 'badge-card--earned': b.earned }"
          >
            <div class="badge-icon"><component :is="BADGE_ICON_MAP[b.icon]" :size="28" /></div>
            <div class="badge-body">
              <div class="badge-name">{{ t.badges[b.id]?.name ?? b.name }}</div>
              <div class="badge-desc">{{ t.badges[b.id]?.desc ?? b.desc }}</div>
              <template v-if="!b.earned">
                <div class="badge-progress" role="progressbar" :aria-label="t.badges[b.id]?.name ?? b.name" :aria-valuenow="b.current" aria-valuemin="0" :aria-valuemax="b.target">
                  <div class="badge-progress-track">
                    <div
                      class="badge-progress-fill"
                      :style="{ width: (b.current / b.target * 100) + '%' }"
                    ></div>
                  </div>
                  <div class="badge-progress-text">{{ b.current }}/{{ b.target }}</div>
                </div>
              </template>
              <div v-else class="badge-earned-label">{{ t.statsEarned }}
                <button type="button" class="badge-share-btn" @click="shareBadge(b)">{{ t.shareBadge }}</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Flavour Profile Wheel -->
      <div class="stats-section">
        <div class="stats-section-label">{{ t.statsFlavorWheel }}</div>
        <div v-if="flavorProfile" class="flavor-wheel-wrap">
          <FlavorWheel :profile="flavorProfile" />
          <div class="flavor-wheel-sub">{{ t.statsFlavorWheelSub }} · {{ flavorProfile.count }}</div>
        </div>
        <div v-else class="flavor-empty">{{ t.statsNotEnoughData }}</div>
      </div>

      <!-- Taste twins -->
      <div class="stats-section" v-if="flavorProfile">
        <div class="stats-section-label">{{ t.tasteTwinsTitle }}</div>
        <div v-if="discoveryMode === 'private'" class="taste-cta">
          <p>{{ t.tastePrivateIntro }}</p>
          <button type="button" class="badge-share-btn taste-open-btn" @click="openTwins">{{ t.tasteEnableDiscovery }}</button>
        </div>
        <template v-else>
          <div v-if="tasteMatchesLoading" class="flavor-empty" role="status">{{ t.loading }}</div>
          <TasteMatchCard
            v-else-if="topMatch"
            :match="topMatch"
            :show-dismiss="false"
            @preview="previewOpen = true"
          />
          <p v-else class="flavor-empty">{{ t.tasteNoMatchesYet }}</p>
          <button type="button" class="badge-share-btn taste-open-btn" @click="openTwins">{{ t.tasteMeetTwins }}</button>
        </template>
      </div>

      <TastePalatePreview
        v-if="previewOpen && topMatch"
        :candidate-id="topMatch.user_id"
        :match="topMatch"
        @close="previewOpen = false"
      />

      <!-- Regional Passport -->
      <div class="stats-section" v-if="passport.length">
        <div class="stats-section-label"><MapIcon :size="11" style="display:inline;vertical-align:middle;margin-right:5px;" />{{ t.statsPassport }}</div>

        <!-- Continent summary headline -->
        <div v-if="continentPassport.length > 1" class="passport-headline">
          {{ t.statsContinentHeadline(passport.length, continentPassport.length) }}
        </div>

        <!-- Continent groups -->
        <div v-if="continentPassport.length > 1" class="continent-groups">
          <div v-for="group in continentPassport" :key="group.continent" class="continent-group">
            <div class="continent-label">{{ continentLabel(group.continent) }}</div>
            <div class="passport-list">
              <div v-for="p in group.countries" :key="p.country" class="passport-row">
                <button type="button" class="passport-country passport-country-btn" @click="jumpToCountry(p.country)">{{ p.country }}</button>
                <div class="passport-bar-wrap" role="img" :aria-label="`${p.country}: ${p.count}`">
                  <div class="passport-bar" :style="{ width: (p.count / passport[0].count * 100) + '%' }"></div>
                </div>
                <div class="passport-count">{{ p.count }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- Flat list fallback (single continent or ungrouped) -->
        <div v-else class="passport-list">
          <div v-for="p in passport" :key="p.country" class="passport-row">
            <button type="button" class="passport-country passport-country-btn" @click="jumpToCountry(p.country)">{{ p.country }}</button>
            <div class="passport-bar-wrap" role="img" :aria-label="`${p.country}: ${p.count}`">
              <div
                class="passport-bar"
                :style="{ width: (p.count / passport[0].count * 100) + '%' }"
              ></div>
            </div>
            <div class="passport-count">{{ p.count }}</div>
          </div>
        </div>
      </div>

      <div class="public-profile">
        <label class="public-profile-label">
          <input type="checkbox" :checked="publicProfile" @change="togglePublicProfile">
          {{ t.publicProfile }}
        </label>
        <p class="public-profile-hint">{{ t.publicProfileHint }}</p>
        <button v-if="publicProfile" type="button" class="badge-share-btn" @click="copyProfileLink">{{ t.shareProfile }}</button>
      </div>

      <div class="stats-footer">{{ t.statsFooter }}</div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowLeft as ArrowLeftIcon,
  Map as MapIcon,
  GlassWater, Hash, Trophy, Globe, Flame, Star, FlaskConical, Users,
} from 'lucide-vue-next'

const BADGE_ICON_MAP = { GlassWater, Hash, Trophy, Globe, Flame, Star, FlaskConical, Users }
import { journal, syncStatus } from '../composables/useWhiskies.js'
import { useBadges } from '../composables/useBadges.js'
import { useI18n } from '../composables/useI18n.js'
import { sb } from '../lib/supabase.js'
import { currentUser } from '../composables/useAuth.js'
import { useToast } from '../composables/useToast.js'
import { useDialog } from '../composables/useDialog.js'
import FlavorWheel from './FlavorWheel.vue'
import TasteMatchCard from './TasteMatchCard.vue'
import TastePalatePreview from './TastePalatePreview.vue'
import { useTasteMatches } from '../composables/useTasteMatches.js'
import { subsOpen } from '../composables/usePanels.js'

const emit = defineEmits(['close'])

const rootEl = ref(null)
useDialog(rootEl, { onClose: () => emit('close') })

const { badges, earnedCount, passport, flavorProfile, continentPassport, quest } = useBadges()
const { tasteMatches, tasteMatchesLoading, discoveryMode, loadMatches } = useTasteMatches()
const previewOpen = ref(false)
const topMatch = computed(() => tasteMatches.value.find(m => m.kind !== 'opposite') || null)
function openTwins() {
  emit('close')
  subsOpen.value = true
}
onMounted(() => {
  if (discoveryMode.value !== 'private') loadMatches()
})
const { t } = useI18n()
const { toast } = useToast()
const publicProfile = computed(() => currentUser.value?.user_metadata?.public_profile === true || currentUser.value?.user_metadata?.public_profile === 'true')
async function togglePublicProfile(e) {
  const on = e.target.checked
  try {
    const tasteDiscovery = on ? 'public' : (discoveryMode.value === 'public' ? 'matches' : discoveryMode.value)
    const { error } = await sb.auth.updateUser({ data: { public_profile: on, taste_discovery: tasteDiscovery } })
    if (error) throw error
    if (currentUser.value) currentUser.value = { ...currentUser.value, user_metadata: { ...(currentUser.value.user_metadata || {}), public_profile: on, taste_discovery: tasteDiscovery } }
  } catch (err) {
    console.error('public profile toggle failed:', err)
    e.target.checked = !on
    toast('⚠ ' + t.value.actionFailed)
  }
}
async function copyProfileLink() {
  const url = `${location.origin}/u/${currentUser.value?.id}`
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(url)
    toast(t.value.linkCopied)
  } catch (err) {
    console.error('copy profile link failed:', err)
    toast('⚠ ' + t.value.linkCopyFailed)
  }
}

async function shareBadge(b) {
  const text = t.value.badgeSharedText?.(t.value.badges[b.id]?.name ?? b.name) || b.name
  const url = `${location.origin}/app`
  if (navigator.share) {
    try { await navigator.share({ title: 'The Dram Journal', text, url }); return }
    catch (err) { if (err?.name === 'AbortError') return }
  }
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(`${text} ${url}`)
    toast(t.value.linkCopied)
  } catch (err) {
    console.error('badge share failed:', err)
    toast('⚠ ' + t.value.linkCopyFailed)
  }
}

const ratedCount = computed(() => journal.value.filter(w => w.rating != null).length)
const avgRating = computed(() => {
  const rated = journal.value.filter(w => w.rating != null)
  if (!rated.length) return '—'
  const avg = rated.reduce((s, w) => s + w.rating, 0) / rated.length
  return avg.toFixed(1)
})
const topCountry = computed(() => passport.value[0]?.country ?? '—')

const CONTINENT_KEY_MAP = {
  'British Isles': 'statsContinentBritishIsles',
  'Europe':        'statsContinentEurope',
  'Americas':      'statsContinentAmericas',
  'Asia':          'statsContinentAsia',
  'Rest of World': 'statsContinentRestOfWorld',
}

const router = useRouter()
function jumpToCountry(country) {
  emit('close')
  router.push({ path: '/app', query: { tab: 'journal', country } })
}

function continentLabel(continent) {
  const key = CONTINENT_KEY_MAP[continent]
  return key ? t.value[key] : continent
}
</script>

<style scoped>
.stats-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: var(--bg-modal, #1e1408);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
@media (pointer: coarse) {
  .badge-share-btn { min-height: 40px; }
  .passport-country-btn { min-height: 40px; padding: 6px 4px; }
}

.stats-panel {
  background: var(--bg-modal, #1e1408);
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  border-radius: 0;
  border: none;
}

/* Centre content on wide screens */
.stats-panel > * {
  max-width: 680px;
  width: 100%;
  align-self: center;
  box-sizing: border-box;
}

/* ── Header ── */
.stats-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 0.5px solid var(--border, rgba(200, 130, 42, 0.15));
  position: sticky;
  top: 0;
  background: var(--bg-modal, #1e1408);
  z-index: 1;
}

.stats-title {
  font-family: 'Inter', sans-serif;
  font-weight: 600;
  letter-spacing: -0.01em;
  font-size: 1rem;
  color: var(--text-primary, #F8F4EE);
}

.stats-close {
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
.stats-close:hover { color: var(--text-primary); background: rgba(200,130,42,0.07); }

/* ── Summary row ── */
.summary-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  padding: 20px 24px;
  border-bottom: 0.5px solid var(--border, rgba(200, 130, 42, 0.15));
}

.summary-stat {
  flex: 1;
  text-align: center;
}

.summary-num {
  font-family: 'JetBrains Mono', monospace;
  font-size: 1.6rem;
  font-weight: 700;
  color: var(--amber-light, #E8A84C);
  line-height: 1;
  margin-bottom: 4px;
}

.summary-denom {
  font-size: 0.9rem;
  font-weight: 400;
  color: var(--peat-light, #8A7060);
}

.summary-lbl {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--peat-light, #8A7060);
}

.summary-divider {
  width: 0.5px;
  height: 36px;
  background: var(--border, rgba(200, 130, 42, 0.15));
  flex-shrink: 0;
}

/* ── Sections ── */
.stats-section {
  padding: 20px 24px;
  border-bottom: 0.5px solid var(--border, rgba(200, 130, 42, 0.12));
}

.stats-section-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--amber, #A8620A);
  margin-bottom: 14px;
}

/* ── My Rankings ── */
.stats-section-sub {
  font-family: 'Inter', sans-serif;
  font-size:0.75rem;
  color: var(--peat-light);
  margin-bottom: 14px;
  line-height: 1.5;
}

.rankings-summary {
  display: flex;
  gap: 0;
  border: 0.5px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
}

.ranking-stat {
  flex: 1;
  text-align: center;
  padding: 14px 10px;
  border-right: 0.5px solid var(--border);
}
.ranking-stat:last-child { border-right: none; }

.ranking-num {
  font-family: 'JetBrains Mono', monospace;
  font-size: 1.3rem;
  font-weight: 700;
  color: var(--amber-light);
  line-height: 1;
  margin-bottom: 4px;
}

.ranking-lbl {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--peat-light);
}

/* ── Badge grid ── */
.badge-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.badge-card {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 12px 14px;
  background: rgba(255, 255, 255, 0.02);
  border: 0.5px solid var(--border, rgba(200, 130, 42, 0.1));
  border-radius: 10px;
  opacity: 0.45;
  transition: opacity 0.2s;
}

.badge-card--earned {
  opacity: 1;
  background: rgba(200, 130, 42, 0.08);
  border-color: var(--border-hi, rgba(200, 130, 42, 0.3));
}

.badge-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
  color: var(--amber, #A8620A);
  opacity: 1;
}

.badge-card:not(.badge-card--earned) .badge-icon {
  color: var(--peat-light, #8A7060);
}

.badge-body {
  flex: 1;
  min-width: 0;
}

.badge-name {
  font-family: 'Inter', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--text-primary, #F8F4EE);
  margin-bottom: 2px;
}

.badge-desc {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light, #8A7060);
  margin-bottom: 6px;
  line-height: 1.4;
}

.taste-cta { color: var(--text-secondary); font-size: 0.85rem; line-height: 1.55; }
.taste-cta p { margin: 0 0 10px; }
.taste-open-btn { margin: 12px 0 0; }
.public-profile { border-top: 0.5px solid var(--border); padding-top: 16px; margin-bottom: 12px; }
.public-profile-label { display: flex; gap: 8px; align-items: center; font-size: 0.85rem; font-weight: 600; cursor: pointer; }
.public-profile-hint { font-size: 0.78rem; color: var(--text-secondary); margin: 6px 0 8px; line-height: 1.5; }
.quest-card { border: 0.5px solid var(--border-hi); border-radius: var(--radius-md, 12px); padding: 14px 16px; background: rgba(200,130,42,0.06); }
.quest-card.done { border-color: var(--success); }
.quest-text { font-size: 0.9rem; font-weight: 600; margin-bottom: 10px; }
.badge-share-btn { margin-left: 8px; background: none; border: 0.5px solid var(--border-hi); border-radius: 999px; color: var(--amber-light); font: inherit; font-size: 0.72rem; padding: 2px 10px; cursor: pointer; }
.badge-earned-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--success);
}

/* Progress bar */
.badge-progress {
  display: flex;
  align-items: center;
  gap: 8px;
}

.badge-progress-track {
  flex: 1;
  height: 3px;
  background: var(--border, rgba(200, 130, 42, 0.15));
  border-radius: 99px;
  overflow: hidden;
}

.badge-progress-fill {
  height: 100%;
  background: var(--amber, #A8620A);
  border-radius: 99px;
  transition: width 0.4s ease;
  min-width: 2px;
}

.badge-progress-text {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  white-space: nowrap;
  flex-shrink: 0;
}

/* ── Passport ── */
.passport-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.passport-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.passport-country-btn { background: none; border: none; font: inherit; color: var(--amber-light); cursor: pointer; text-align: left; padding: 0; text-decoration: underline; text-underline-offset: 3px; }
.passport-country {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-secondary);
  width: 110px;
  max-width: 32%;
  flex-shrink: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stats-syncing {
  text-align: center;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  color: var(--peat-light);
  padding: 10px 20px 0;
}

.passport-bar-wrap {
  flex: 1;
  height: 5px;
  background: var(--border, rgba(200, 130, 42, 0.12));
  border-radius: 99px;
  overflow: hidden;
}

.passport-bar {
  height: 100%;
  background: var(--amber, #A8620A);
  border-radius: 99px;
  min-width: 4px;
  transition: width 0.4s ease;
}

.passport-count {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--amber-light, #E8A84C);
  width: 24px;
  text-align: right;
  flex-shrink: 0;
}

/* ── Flavour Wheel ── */
.flavor-wheel-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.flavor-wheel-sub {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light, #8A7060);
  text-align: center;
  font-style: italic;
}

.flavor-empty {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light, #8A7060);
  font-style: italic;
  line-height: 1.5;
}

/* ── Passport enhancements ── */
.passport-headline {
  font-family: 'Inter', sans-serif;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-secondary, #C0A882);
  margin-bottom: 14px;
}

.continent-groups {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.continent-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.continent-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--amber, #A8620A);
  margin-bottom: 4px;
}

/* ── Footer ── */
.stats-footer {
  padding: 16px 24px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  line-height: 1.5;
  text-align: center;
  font-style: italic;
}
</style>
