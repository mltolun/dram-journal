<template>
  <RouterView />
  <BadgeToast />
  <ConfirmDialog v-if="confirmState" />
  <Teleport to="body">
    <Transition name="toast">
      <div v-if="toastVisible" class="toast" :role="toastMsg.startsWith('⚠') ? 'alert' : 'status'" aria-live="polite">{{ toastMsg }}</div>
    </Transition>
    <div class="action-toast-stack">
      <TransitionGroup name="toast">
        <div v-for="item in actionToasts" :key="item.id" class="toast toast--action" role="status" aria-live="polite"
          @mouseenter="pauseActionToast(item.id)" @mouseleave="resumeActionToast(item.id, item.duration)"
          @focusin="pauseActionToast(item.id)" @focusout="resumeActionToast(item.id, item.duration)">
          <span class="toast-action-msg">{{ item.msg }}</span>
          <button v-if="item.actionLabel" type="button" class="toast-action-btn" @click="runAction(item)">{{ item.actionLabel }}</button>
          <button type="button" class="toast-dismiss-btn" :aria-label="t.close" @click="dismissActionToast(item.id)">✕</button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup>
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { sb } from './lib/supabase.js'
import { currentUser } from './composables/useAuth.js'
import { useToast } from './composables/useToast.js'
import { useConfirm } from './composables/useConfirm.js'
import { useI18n } from './composables/useI18n.js'
import BadgeToast from './components/BadgeToast.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'

const router = useRouter()
const { toastMsg, toastVisible, actionToasts, dismissActionToast, pauseActionToast, resumeActionToast } = useToast()
const { confirmState } = useConfirm()
const { t } = useI18n()

function runAction(item) {
  dismissActionToast(item.id)
  item.onAction?.()
}

onMounted(() => {
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      router.push('/reset')
    } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
      // INITIAL_SESSION restores a persisted session on cold load; without
      // it signed-in visitors on direct links (e.g. /u/<id>) read as logged out.
      currentUser.value = session?.user ?? null
    } else if (event === 'SIGNED_OUT') {
      currentUser.value = null
      router.push('/')
    }
  })
})
</script>

<style>
.toast-enter-active, .toast-leave-active { transition: all 0.3s; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(20px); }
.action-toast-stack {
  position: fixed; bottom: 4.25rem; right: 1.5rem; z-index: 10001;
  display: flex; flex-direction: column; gap: 8px; align-items: flex-end;
}
.toast--action {
  position: static; pointer-events: auto;
  display: flex; align-items: center; gap: 10px;
  max-width: min(420px, calc(100vw - 2rem));
}
.toast-action-msg { flex: 1; }
.toast-action-btn {
  background: var(--amber); color: var(--on-amber); border: none; border-radius: 999px;
  font: inherit; font-weight: 700; font-size:0.75rem; padding: 4px 12px; cursor: pointer; flex-shrink: 0;
}
.toast-dismiss-btn {
  background: none; border: none; color: var(--text-secondary); cursor: pointer;
  font-size:0.75rem; padding: 4px; flex-shrink: 0; line-height: 1;
}
@media (max-width: 680px) {
  .action-toast-stack { bottom: 5rem; right: 1rem; left: 1rem; align-items: stretch; }
}
</style>
