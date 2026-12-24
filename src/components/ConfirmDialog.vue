<template>
  <Teleport to="body">
    <div v-if="confirmState" class="modal-backdrop open confirm-backdrop" ref="rootEl" role="alertdialog" aria-modal="true" aria-labelledby="confirm-message" aria-describedby="confirm-message" @click.self="settle(false)">
      <div class="modal modal--xs confirm-card">
        <p id="confirm-message" class="confirm-message">{{ confirmState.message }}</p>
        <div class="modal-actions confirm-actions">
          <button class="btn-save" :class="{ 'btn-danger': confirmState.danger }" @click="settle(true)">{{ confirmState.confirmLabel || t.confirm }}</button>
          <button class="btn-cancel" @click="settle(false)">{{ confirmState.cancelLabel || t.cancel }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref } from 'vue'
import { useConfirm } from '../composables/useConfirm.js'
import { useDialog } from '../composables/useDialog.js'
import { useI18n } from '../composables/useI18n.js'

const { t } = useI18n()
const { confirmState, settle } = useConfirm()
const rootEl = ref(null)

// Mounted by App.vue only while confirmState is set, so this dialog layer
// is on the stack only while a confirmation is open (Escape = cancel).
useDialog(rootEl, {
  onClose: () => settle(false),
  initialFocus: () => rootEl.value?.querySelector('.btn-cancel'),
})
</script>

<style scoped>
.confirm-backdrop { z-index: 6000; }
.confirm-card { padding: 4px 0 0; }
.confirm-message { padding: 20px 20px 4px; font-size: 0.95rem; line-height: 1.55; color: var(--text-primary); }
.confirm-actions { justify-content: flex-end; }
.btn-danger { background: var(--danger); color: var(--on-danger); }
.btn-danger:hover { background: var(--danger); filter: brightness(1.12); }
</style>
