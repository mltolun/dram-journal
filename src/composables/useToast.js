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
    toastTimer = setTimeout(() => { toastVisible.value = false }, 2400)
  }

  function dismissActionToast(id) {
    clearTimeout(actionTimers.get(id))
    actionTimers.delete(id)
    actionToasts.value = actionToasts.value.filter((t) => t.id !== id)
  }

  function toastAction(msg, { actionLabel = '', onAction = null, duration = 7000 } = {}) {
    const id = ++actionSeq
    actionToasts.value = [...actionToasts.value.slice(-2), { id, msg, actionLabel, onAction }]
    actionTimers.set(id, setTimeout(() => dismissActionToast(id), duration))
    return { id, runAction: () => { dismissActionToast(id); onAction?.() }, dismiss: () => dismissActionToast(id) }
  }

  return { toast, toastMsg, toastVisible, actionToasts, toastAction, dismissActionToast }
}
