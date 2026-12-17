import { ref } from 'vue'

// Promise-based confirmation, rendered once by ConfirmDialog in App.vue.
// Replaces window.confirm everywhere: consistent styling, i18n labels,
// focus trapping via useDialog, and no jarring native chrome on mobile.
export const confirmState = ref(null) // { message, confirmLabel, cancelLabel, danger, resolve }

export function useConfirm() {
  function confirmAction({ message, confirmLabel, cancelLabel, danger = false } = {}) {
    return new Promise((resolve) => {
      confirmState.value = { message: message || '', confirmLabel, cancelLabel, danger, resolve }
    })
  }

  function settle(value) {
    const state = confirmState.value
    if (!state) return
    confirmState.value = null
    state.resolve?.(value)
  }

  return { confirmState, confirmAction, settle }
}
