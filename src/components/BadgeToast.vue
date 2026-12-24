<template>
  <Teleport to="body">
    <Transition name="badge-toast">
      <div v-if="badgeToastVisible && badgeToastData" class="badge-toast" role="status" aria-live="polite"
        @mouseenter="pauseBadgeToast" @mouseleave="resumeBadgeToast" @focusin="pauseBadgeToast" @focusout="resumeBadgeToast">
        <div class="badge-toast-label">{{ t.badgeUnlocked }}</div>
        <div class="badge-toast-icon" aria-hidden="true"><component :is="BADGE_ICON_MAP[badgeToastData.icon]" :size="38" /></div>
        <div class="badge-toast-name">{{ t.badges[badgeToastData.id]?.name ?? badgeToastData.name }}</div>
        <div class="badge-toast-desc">{{ t.badges[badgeToastData.id]?.desc ?? badgeToastData.desc }}</div>
        <button type="button" class="badge-toast-cta" @click="openBadge">{{ t.badgeViewCta }}</button>
        <button type="button" class="badge-toast-close" :aria-label="t.close" @click="dismissBadgeToast">✕</button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { useBadgeToast } from '../composables/useBadgeToast.js'
import { useI18n } from '../composables/useI18n.js'
import { statsOpen } from '../composables/usePanels.js'
import { track } from '../lib/analytics.js'
import { GlassWater, Hash, Trophy, Globe, Flame, Star, FlaskConical, Users } from 'lucide-vue-next'

const BADGE_ICON_MAP = { GlassWater, Hash, Trophy, Globe, Flame, Star, FlaskConical, Users }

const { badgeToastData, badgeToastVisible, dismissBadgeToast, pauseBadgeToast, resumeBadgeToast } = useBadgeToast()
const { t } = useI18n()

function openBadge() {
  track('badge_toast_clicked', { badge: badgeToastData.value?.id })
  dismissBadgeToast()
  statsOpen.value = true
}
</script>

<style scoped>
.badge-toast {
  position: fixed;
  top: 24px;
  left: 50%;
  translate: -50% 0;
  z-index: 5900;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 18px 28px 16px;
  background: var(--bg-modal, #1e1408);
  border: 1px solid var(--amber, #A8620A);
  border-radius: 14px;
  box-shadow: 0 0 0 1px rgba(200, 130, 42, 0.15), 0 8px 32px rgba(0, 0, 0, 0.5), 0 0 24px rgba(168, 98, 10, 0.2);
  min-width: 200px;
  text-align: center;
  pointer-events: none;
}

.badge-toast-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--amber, #A8620A);
  margin-bottom: 6px;
}

.badge-toast-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--amber, #A8620A);
  margin-bottom: 6px;
}

.badge-toast-name {
  font-family: 'Inter', sans-serif;
  font-size: 0.9rem;
  font-weight: 600;
  color: var(--text-primary, #F8F4EE);
  letter-spacing: -0.01em;
}

.badge-toast-desc {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light, #8A7060);
  line-height: 1.4;
  max-width: 180px;
}

.badge-toast-close {
  pointer-events: auto;
  position: absolute;
  top: 6px;
  right: 6px;
  min-width: 40px;
  min-height: 40px;
  background: none;
  border: none;
  color: var(--peat-light, #8A7060);
  cursor: pointer;
  font-size: 0.85rem;
}
.badge-toast-cta {
  pointer-events: auto;
  margin-top: 8px;
  min-height: 40px;
  padding: 6px 16px;
  border-radius: 999px;
  border: 0.5px solid var(--amber, #A8620A);
  background: rgba(200, 130, 42, 0.12);
  color: var(--amber-light, #C8822A);
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.7rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  cursor: pointer;
}
.badge-toast-cta:hover { background: rgba(200, 130, 42, 0.22); }

/* Transition */
.badge-toast-enter-active { transition: opacity 0.3s ease, translate 0.3s ease; }
.badge-toast-leave-active { transition: opacity 0.25s ease, translate 0.25s ease; }
.badge-toast-enter-from   { opacity: 0; translate: -50% -12px; }
.badge-toast-leave-to     { opacity: 0; translate: -50% -8px; }
</style>
