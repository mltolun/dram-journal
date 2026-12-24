import { ref } from 'vue'

export const toastMsg = ref('')
export const toastVisible = ref(false)
let toastTimer = null

// Action toasts (e.g. "Moved to trash — Undo") stack independently of the
// plain message toast above, stay longer, and carry a button + dismiss.
export const actionToasts = ref([])
let actionSeq = 0
const actionTimers = new Map()

export function useToast() {
  function toast(msg) {
    toastMsg.value = msg
    toastVisible.value = true
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { toastVisible.value = false }, 4000)
  }

  function dismissActionToast(id) {
    clearTimeout(actionTimers.get(id))
    actionTimers.delete(id)
    actionToasts.value = actionToasts.value.filter((t) => t.id !== id)
  }

  function armActionTimer(id, duration) {
    clearTimeout(actionTimers.get(id))
    actionTimers.set(id, setTimeout(() => dismissActionToast(id), duration))
  }

  // Hover/focus pauses the countdown so keyboard users can actually reach
  // the action button (usually at the end of the tab order) before it fires.
  function pauseActionToast(id) {
    clearTimeout(actionTimers.get(id))
    actionTimers.delete(id)
  }
  function resumeActionToast(id, duration = 7000) {
    if (actionToasts.value.some((t) => t.id === id)) armActionTimer(id, duration)
  }

  function toastAction(msg, { actionLabel = '', onAction = null, duration = 7000 } = {}) {
    const id = ++actionSeq
    actionToasts.value = [...actionToasts.value.slice(-2), { id, msg, actionLabel, onAction, duration }]
    armActionTimer(id, duration)
    return { id, runAction: () => { dismissActionToast(id); onAction?.() }, dismiss: () => dismissActionToast(id) }
  }

  return { toast, toastMsg, toastVisible, actionToasts, toastAction, dismissActionToast, pauseActionToast, resumeActionToast }
}
