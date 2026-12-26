<template>
  <!-- Phones only: the sidebar's Quick Stats (which carries this on desktop) is hidden there. -->
  <button v-if="visible" type="button" class="progress-strip" @click="onStripClick" :aria-label="streakDue ? t.streakDue(streak.weeks) : t.statsAndBadges">
    <span v-if="streak.weeks >= 1" class="ps-streak" :class="{ 'ps-streak--due': !streak.loggedThisWeek }">
      <FlameIcon :size="14" aria-hidden="true" />
      <span>{{ streak.loggedThisWeek ? t.streakWeeks(streak.weeks) : t.streakDue(streak.weeks) }}</span>
    </span>
    <span v-if="nextBadge" class="ps-badge">
      <span class="ps-badge-top">
        <span class="ps-badge-name">{{ t.nextBadgeLabel }} {{ t.badges[nextBadge.id]?.name ?? nextBadge.name }}</span>
        <span class="ps-badge-count">{{ nextBadge.current }}/{{ nextBadge.target }}</span>
      </span>
      <span class="ps-track" aria-hidden="true"><span class="ps-fill" :style="{ width: pct + '%' }"></span></span>
      <span v-if="!quest.done" class="ps-quest">{{ t.questTitle }}: {{ t[quest.id](quest.current, quest.target) }}</span>
    </span>
    <span v-else class="ps-badge ps-badge-name">{{ t.allBadgesEarned }}</span>
    <ChevronRightIcon :size="14" class="ps-chevron" aria-hidden="true" />
  </button>
</template>

<script setup>
import { computed, watch } from 'vue'
import { storage } from '../lib/storage.js'
import { track } from '../lib/analytics.js'
import { Flame as FlameIcon, ChevronRight as ChevronRightIcon } from 'lucide-vue-next'
import { useI18n } from '../composables/useI18n.js'
import { useBadges } from '../composables/useBadges.js'
import { journal, dramLogs } from '../composables/useWhiskies.js'
import { statsOpen } from '../composables/usePanels.js'
import { weekStreak } from '../lib/streak.js'

const { t } = useI18n()
const { badges, quest } = useBadges()

const visible = computed(() => journal.value.length > 0)

const streak = computed(() => weekStreak(dramLogs.value.map(l => l.tasted_at || l.created_at)))
const streakDue = computed(() => streak.value.weeks >= 1 && !streak.value.loggedThisWeek)

// Record each spent freeze once.
watch(streak, (s) => {
  if (!s.frozen || storage.get('dj_streak_frozen') === String(s.weeks)) return
  storage.set('dj_streak_frozen', s.weeks)
  track('streak_frozen', { weeks: s.weeks })
}, { immediate: true })

// A due streak is a call to action, not a statistic: go straight to logging.
function onStripClick() {
  if (streakDue.value) window.dispatchEvent(new CustomEvent('dj:open-add'))
  else statsOpen.value = true
}

// Same rule as the desktop sidebar: the unearned badge closest to completion.
const nextBadge = computed(() =>
  badges.value
    .filter(b => !b.earned)
    .sort((a, b) => (b.current / b.target) - (a.current / a.target))[0] ?? null
)
const pct = computed(() =>
  nextBadge.value ? Math.min(100, Math.round((nextBadge.value.current / nextBadge.value.target) * 100)) : 0
)
</script>

<style scoped>
.progress-strip { display: none; }

.ps-quest { font-size: 0.72rem; color: var(--peat-light); }

@media (max-width: 768px) {
  .progress-strip {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 48px;
    padding: 8px 12px;
    margin-bottom: 12px;
    background: var(--bg-card);
    border: 0.5px solid var(--border);
    border-radius: 10px;
    color: var(--text-primary);
    font-family: 'Inter', sans-serif;
    text-align: left;
    cursor: pointer;
  }
  .ps-streak {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--amber-light);
    padding-right: 12px;
    border-right: 0.5px solid var(--border);
  }
  .ps-streak--due { color: var(--text-secondary); }
  .ps-badge { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
  .ps-badge-top { display: flex; justify-content: space-between; gap: 8px; }
  .ps-badge-name {
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ps-badge-count { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; color: var(--peat-light); flex-shrink: 0; }
  .ps-track { display: block; height: 4px; border-radius: 2px; background: var(--bg-bar-track); overflow: hidden; }
  .ps-fill { display: block; height: 100%; border-radius: 2px; background: var(--amber); }
  .ps-chevron { color: var(--peat-light); flex-shrink: 0; }
}
</style>
