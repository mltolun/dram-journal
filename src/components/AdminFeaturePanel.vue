<template>
  <div class="subs-overlay" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.frAdminTitle" @click.self="onBackdrop">
    <div class="subs-panel admin-panel">

      <!-- Header -->
      <div class="subs-header">
        <div class="subs-title">{{ t.frAdminTitle }} <span class="admin-badge">{{ t.frAdminBadge }}</span></div>
        <button class="subs-close" :aria-label="t.close" @click="$emit('close')"><XIcon :size="14" aria-hidden="true" /></button>
      </div>

      <!-- Filters -->
      <div class="admin-filters" role="group" :aria-label="t.frAdminFilters">
        <button
          v-for="f in FILTERS"
          :key="f.value"
          class="filter-chip"
          :class="{ active: activeFilter === f.value }"
          :aria-pressed="activeFilter === f.value"
          @click="activeFilter = f.value"
        >
          {{ f.label }}
          <span class="filter-count">{{ countByStatus(f.value) }}</span>
        </button>
      </div>

      <!-- List -->
      <div class="admin-list">
        <div v-if="loading" class="fr-loading" role="status">{{ t.frLoading }}</div>
        <div v-else-if="loadError" class="fr-empty" role="alert">
          <div>{{ t.frAdminLoadFailed }}</div>
        </div>

        <div v-else-if="accessDenied" class="fr-empty access-denied" role="alert">
          <div class="fr-empty-icon"><LockIcon :size="32" /></div>
          <div class="access-denied-title">{{ t.frAdminAccessDenied }}</div>
          <div class="access-denied-body">{{ t.frAdminAccessDeniedBody }}</div>
        </div>

        <div v-else-if="filtered.length === 0" class="fr-empty">
          <div class="fr-empty-icon"><CheckCircleIcon :size="36" /></div>
          <div>{{ t.frAdminEmpty }}</div>
        </div>

        <div
          v-for="req in filtered"
          :key="req.id"
          class="admin-item"
          :class="`admin-item--${req.status}`"
        >
          <!-- Top row -->
          <div class="admin-item-top">
            <div class="admin-item-left">
              <div class="admin-item-title">{{ req.title }}</div>
              <div class="admin-item-submitter">{{ req.user_email }} · {{ formatDate(req.created_at) }}</div>
            </div>
            <div class="fr-status-badge" :class="`badge--${req.status}`">{{ STATUS_LABELS[req.status] }}</div>
          </div>

          <!-- Detail -->
          <div class="admin-item-body" v-if="expanded === req.id" :id="`admin-manage-${req.id}`">
            <div class="admin-field-group">
              <div class="admin-field-label">{{ t.frProblemStatement }}</div>
              <div class="admin-field-value">{{ req.description }}</div>
            </div>
            <div class="admin-field-group">
              <div class="admin-field-label">{{ t.frUserImpact }}</div>
              <div class="admin-field-value">{{ req.impact }}</div>
            </div>

            <!-- Admin controls -->
            <div class="admin-controls">
              <!-- Status -->
              <div class="admin-control-row">
                <label class="admin-ctrl-label" :for="`admin-status-${req.id}`">{{ t.frAdminStatusLabel }}</label>
                <div class="admin-select-wrap">
                  <select :id="`admin-status-${req.id}`" v-model="drafts[req.id].status" class="admin-select">
                    <option v-for="s in STATUSES" :key="s.value" :value="s.value">{{ s.label }}</option>
                  </select>
                </div>
              </div>

              <!-- Priority -->
              <div class="admin-control-row">
                <label class="admin-ctrl-label" :for="`admin-priority-${req.id}`">{{ t.frAdminPriorityLabel }}</label>
                <div class="admin-select-wrap">
                  <select :id="`admin-priority-${req.id}`" v-model="drafts[req.id].priority" class="admin-select">
                    <option value="">{{ t.frAdminPriorityNone }}</option>
                    <option value="low">{{ t.frPriorityLow }}</option>
                    <option value="medium">{{ t.frPriorityMedium }}</option>
                    <option value="high">{{ t.frPriorityHigh }}</option>
                    <option value="critical">{{ t.frPriorityCritical }}</option>
                  </select>
                </div>
              </div>

              <!-- Due date -->
              <div class="admin-control-row">
                <label class="admin-ctrl-label" :for="`admin-due-${req.id}`">{{ t.frAdminDueDateLabel }}</label>
                <input
                  :id="`admin-due-${req.id}`"
                  type="date"
                  v-model="drafts[req.id].due_date"
                  class="admin-date-input"
                />
              </div>

              <!-- Admin note -->
              <div class="admin-control-row admin-control-row--col">
                <label class="admin-ctrl-label" :for="`admin-note-${req.id}`">
                  {{ t.frAdminNoteLabel }}
                  <span class="admin-ctrl-hint">{{ t.frAdminNoteHint }}</span>
                </label>
                <textarea
                  :id="`admin-note-${req.id}`"
                  v-model="drafts[req.id].admin_note"
                  class="admin-note-input"
                  :placeholder="t.frAdminNotePlaceholder"
                  rows="2"
                ></textarea>
              </div>

              <!-- Actions -->
              <div class="admin-action-row">
                <button
                  class="admin-save-btn"
                  @click="doSave(req)"
                  :disabled="saving === req.id"
                >
                  {{ saving === req.id ? t.frAdminSaving : t.frAdminSave }}
                </button>
                <button class="admin-delete-btn" @click="confirmDelete(req)">{{ t.frAdminDelete }}</button>
              </div>

              <div v-if="saveSuccess === req.id" class="admin-save-ok" role="status">{{ t.frAdminSaved }}</div>
              <div v-if="saveError === req.id" class="admin-save-err" role="alert">{{ t.frAdminSaveFailed }}</div>
            </div>
          </div>

          <button class="fr-expand-btn" @click="toggleExpand(req)" :aria-expanded="expanded === req.id" :aria-controls="`admin-manage-${req.id}`">
            {{ expanded === req.id ? t.frAdminCollapse : t.frAdminManage }}
          </button>
        </div>
      </div>

      <!-- Delete confirm modal -->
      <div v-if="deleteTarget" ref="confirmEl" class="admin-confirm-overlay" role="dialog" aria-modal="true" :aria-label="t.frAdminDeleteConfirm" @click.self="deleteTarget = null">
        <div class="admin-confirm-box">
          <div class="admin-confirm-title">{{ t.frAdminDeleteConfirm }}</div>
          <div class="admin-confirm-sub">{{ deleteTarget.title }}</div>
          <div v-if="deleteError" class="admin-save-err" role="alert">{{ t.frAdminDeleteFailed }}</div>
          <div class="admin-confirm-actions">
            <button class="admin-delete-confirm-btn" :disabled="deleting" @click="doDelete">{{ deleting ? t.frAdminDeleting : t.frAdminDeleteYes }}</button>
            <button class="admin-cancel-btn" :disabled="deleting" @click="deleteTarget = null">{{ t.frAdminCancel }}</button>
          </div>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, reactive, watch, nextTick } from 'vue'
import { X as XIcon, CheckCircle as CheckCircleIcon, Lock as LockIcon } from 'lucide-vue-next'
import { useFeatureRequests, featureRequests } from '../composables/useFeatureRequests.js'
import { currentUser } from '../composables/useAuth.js'
import { useI18n } from '../composables/useI18n.js'
import { useToast } from '../composables/useToast.js'
import { pushDialog, focusFirstIn } from '../composables/useDialog.js'

const emit = defineEmits(['close'])

const rootEl = ref(null)
const confirmEl = ref(null)
const { toast } = useToast()
let popRoot = null
let prevFocus = null

onMounted(async () => {
  prevFocus = document.activeElement
  popRoot = pushDialog(() => (deleteTarget.value ? confirmEl.value : rootEl.value), onEscape)
  // pushDialog only registers the stack/history — move focus into the panel
  // explicitly so keyboard users don't stay on the trigger behind the overlay.
  await nextTick()
  focusFirstIn(rootEl.value)
})
onBeforeUnmount(() => {
  if (popRoot) popRoot()
  if (prevFocus && typeof prevFocus.focus === 'function' && prevFocus.isConnected) prevFocus.focus()
})
watch(deleteTarget, async (val) => {
  await nextTick()
  if (val) confirmEl.value?.querySelector('.admin-cancel-btn')?.focus()
  else focusFirstIn(rootEl.value)
})
function onEscape() {
  if (deleteTarget.value) deleteTarget.value = null
  else emit('close')
}
function onBackdrop() {
  onEscape()
}
// keep plain onMounted below for data loading (merged further down)

const { loadAllRequests, loadAdminStatus, updateRequest, deleteRequest } = useFeatureRequests()
const { t, locale } = useI18n()

const STATUS_LABELS = computed(() => ({
  open:        t.value.frStatusOpen,
  accepted:    t.value.frStatusAccepted,
  in_progress: t.value.frStatusInProgress,
  done:        t.value.frStatusDone,
  declined:    t.value.frStatusDeclined,
}))

const STATUSES = computed(() =>
  Object.entries(STATUS_LABELS.value).map(([value, label]) => ({ value, label }))
)

const FILTERS = computed(() => [
  { label: t.value.frAdminFilterAll, value: 'all' },
  { label: t.value.frStatusOpen,        value: 'open' },
  { label: t.value.frStatusAccepted,    value: 'accepted' },
  { label: t.value.frStatusInProgress,  value: 'in_progress' },
  { label: t.value.frStatusDone,        value: 'done' },
  { label: t.value.frStatusDeclined,    value: 'declined' },
])

const activeFilter  = ref('all')
const expanded      = ref(null)
const loading       = ref(false)
const loadError     = ref(false)
const accessDenied  = ref(false)
const saving        = ref(null)
const saveSuccess   = ref(null)
const saveError     = ref(null)
const deleteTarget  = ref(null)

// Per-row editable drafts
const drafts = reactive({})

function initDraft(req) {
  if (!drafts[req.id]) {
    drafts[req.id] = {
      status:     req.status,
      priority:   req.priority || '',
      due_date:   req.due_date ? req.due_date.slice(0, 10) : '',
      admin_note: req.admin_note || '',
    }
  }
}

function toggleExpand(req) {
  if (expanded.value === req.id) {
    expanded.value = null
  } else {
    initDraft(req)
    expanded.value = req.id
  }
}

const filtered = computed(() => {
  if (activeFilter.value === 'all') return featureRequests.value
  return featureRequests.value.filter(r => r.status === activeFilter.value)
})

function countByStatus(status) {
  if (status === 'all') return featureRequests.value.length
  return featureRequests.value.filter(r => r.status === status).length
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString(locale.value === 'es' ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })
}

async function doSave(req) {
  saving.value    = req.id
  saveSuccess.value = null
  saveError.value   = null
  try {
    const d = drafts[req.id]
    await updateRequest(req.id, {
      status:     d.status,
      priority:   d.priority || null,
      due_date:   d.due_date  || null,
      admin_note: d.admin_note.trim() || null,
    })
    saveSuccess.value = req.id
    setTimeout(() => { if (saveSuccess.value === req.id) saveSuccess.value = null }, 3000)
  } catch {
    saveError.value = req.id
    setTimeout(() => { if (saveError.value === req.id) saveError.value = null }, 3000)
  } finally {
    saving.value = null
  }
}

function confirmDelete(req) {
  deleteTarget.value = req
}

const deleting = ref(false)
const deleteError = ref(false)

async function doDelete() {
  if (!deleteTarget.value || deleting.value) return
  deleting.value = true
  deleteError.value = false
  try {
    await deleteRequest(deleteTarget.value.id)
    toast(t.value.frAdminDeleted)
    if (expanded.value === deleteTarget.value.id) expanded.value = null
    deleteTarget.value = null
  } catch (e) {
    console.error('deleteRequest failed:', e)
    deleteError.value = true
  } finally {
    deleting.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    const ok = await loadAdminStatus()
    if (!ok) {
      accessDenied.value = true
      loading.value = false
      return
    }
    await loadAllRequests()
  } catch (e) {
    console.error('loadAllRequests failed:', e)
    loadError.value = true
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
/* ── Modal shell (must be defined locally — scoped styles don't inherit) ── */
.subs-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(20, 12, 4, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.subs-panel {
  background: var(--bg-modal, #1e1408);
  border: 0.5px solid var(--border-hi, rgba(200,130,42,0.35));
  border-radius: 16px;
  width: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.subs-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px 16px;
  border-bottom: 0.5px solid var(--border, rgba(200,130,42,0.15));
  flex-shrink: 0;
}
.subs-title {
  font-family: 'Inter', sans-serif; font-weight: 600; letter-spacing: -0.01em;
  font-size: 1.15rem;
  color: var(--text-primary, #F8F4EE);
  display: flex;
  align-items: center;
  gap: 8px;
}
.subs-close {
  background: none;
  border: none;
  color: var(--peat-light);
  font-size: 0.9rem;
  cursor: pointer;
  padding: 4px 6px;
  border-radius: 4px;
  transition: color 0.15s;
}
.subs-close:hover { color: var(--text-primary); }

/* ── Admin panel sizing ── */
.admin-panel {
  max-height: 92dvh;
  max-width: 560px;
}

.admin-badge {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: rgba(200,130,42,0.2);
  color: var(--amber-light);
  padding: 2px 7px;
  border-radius: 999px;
  margin-left: 8px;
  vertical-align: middle;
}

/* Filters */
.admin-filters {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  padding: 12px 20px;
  border-bottom: 0.5px solid var(--border);
  flex-shrink: 0;
}
.filter-chip {
  display: flex;
  align-items: center;
  gap: 5px;
  background: none;
  border: 0.5px solid var(--border);
  border-radius: 999px;
  padding: 4px 11px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.15s;
}
.filter-chip:hover  { border-color: var(--amber); color: var(--text-primary); }
.filter-chip.active { border-color: var(--amber); background: rgba(200,130,42,0.12); color: var(--amber-light); }
.filter-count {
  background: rgba(200,130,42,0.15);
  color: var(--amber-light);
  border-radius: 999px;
  padding: 0 5px;
  font-size:0.75rem;
  line-height: 1.6;
  min-width: 16px;
  text-align: center;
}

/* List */
.admin-list {
  flex: 1;
  overflow-y: auto;
  padding: 16px 20px 24px;
}
.fr-loading {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  padding: 20px 0;
  text-align: center;
}
.fr-empty {
  text-align: center;
  padding: 28px 0;
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  color: var(--peat-light);
  line-height: 1.6;
}
.fr-empty-icon { font-size: 1.6rem; margin-bottom: 8px; }

/* Item card */
.admin-item {
  border: 0.5px solid var(--border);
  border-radius: 9px;
  padding: 12px 14px;
  margin-bottom: 10px;
  background: rgba(200,130,42,0.04);
}
.admin-item--done     { border-color: rgba(29,158,117,0.35); }
.admin-item--accepted { border-color: rgba(100,180,255,0.25); }
.admin-item--declined { opacity: 0.6; }
.admin-item--in_progress { border-color: rgba(200,130,42,0.35); }

.admin-item-top {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 4px;
}
.admin-item-left { flex: 1; }
.admin-item-title {
  font-family: 'Inter', sans-serif;
  font-size: 0.84rem;
  font-weight: 500;
  color: var(--text-primary);
  line-height: 1.3;
  margin-bottom: 3px;
}
.admin-item-submitter {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
}

/* Status badge (shared with user panel) */
.fr-status-badge {
  flex-shrink: 0;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  border-radius: 999px;
  padding: 2px 8px;
}
.badge--open        { background: rgba(200,130,42,0.15); color: var(--amber-light); }
.badge--accepted    { background: rgba(100,180,255,0.15); color: var(--info); }
.badge--in_progress { background: rgba(200,130,42,0.25); color: var(--amber); }
.badge--done        { background: rgba(29,158,117,0.2);  color: var(--success-soft); }
.badge--declined    { background: rgba(226,75,74,0.12);  color: var(--danger); }

/* Item body */
.admin-item-body {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 0.5px solid var(--border);
}
.admin-field-group { margin-bottom: 10px; }
.admin-field-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--peat-light);
  margin-bottom: 3px;
}
.admin-field-value {
  font-family: 'Inter', sans-serif;
  font-size: 0.76rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

/* Controls */
.admin-controls {
  margin-top: 14px;
  padding: 12px;
  background: rgba(200,130,42,0.05);
  border-radius: 8px;
  border: 0.5px solid var(--border);
}
.admin-control-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.admin-control-row--col {
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
}
.admin-ctrl-label {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--text-secondary);
  min-width: 72px;
  flex-shrink: 0;
}
.admin-ctrl-hint {
  font-size:0.75rem;
  color: var(--peat-light);
  margin-left: 4px;
  text-transform: none;
  letter-spacing: 0;
}
.admin-select-wrap { flex: 1; }
.admin-select,
.admin-date-input {
  width: 100%;
  background: var(--bg-input, rgba(200,130,42,0.06));
  border: 0.5px solid var(--border);
  border-radius: 6px;
  padding: 7px 9px;
  font-family: 'Inter', sans-serif;
  font-size: 0.75rem;
  color: var(--text-primary);
  cursor: pointer;
}
.admin-select:focus,
.admin-date-input:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(200,130,42,0.35); }
@media (pointer: coarse) {
  .subs-close, .filter-chip, .fr-expand-btn, .admin-save-btn, .admin-delete-btn { min-height: 40px; }
}

.admin-note-input {
  width: 100%;
  box-sizing: border-box;
  background: var(--bg-input, rgba(200,130,42,0.06));
  border: 0.5px solid var(--border);
  border-radius: 6px;
  padding: 7px 9px;
  font-family: 'Inter', sans-serif;
  font-size: 0.75rem;
  color: var(--text-primary);
  resize: vertical;
  min-height: 54px;
}
.admin-note-input:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(200,130,42,0.35); }

.admin-action-row {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.admin-save-btn {
  flex: 1;
  padding: 9px 0;
  background: var(--amber);
  color: var(--on-amber);
  border: none;
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  cursor: pointer;
  transition: opacity 0.2s;
}
.admin-save-btn:hover:not(:disabled) { opacity: 0.85; }
.admin-save-btn:disabled { opacity: 0.45; cursor: not-allowed; }

.admin-delete-btn {
  padding: 9px 14px;
  background: none;
  border: 0.5px solid rgba(226,75,74,0.4);
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--danger);
  cursor: pointer;
  transition: background 0.15s;
}
.admin-delete-btn:hover { background: rgba(226,75,74,0.1); }

.admin-save-ok  { font-family: 'JetBrains Mono', monospace; font-size:0.75rem; color: var(--success-soft); margin-top: 6px; }
.admin-save-err { font-family: 'JetBrains Mono', monospace; font-size:0.75rem; color: var(--danger); margin-top: 6px; }

.fr-expand-btn {
  background: none;
  border: none;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--peat-light);
  cursor: pointer;
  padding: 4px 0 0;
  margin-top: 4px;
  transition: color 0.15s;
}
.fr-expand-btn:hover { color: var(--amber-light); }

/* Delete confirm */
.admin-confirm-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: inherit;
  z-index: 10;
}
.admin-confirm-box {
  background: var(--bg-modal);
  border: 0.5px solid var(--border-hi);
  border-radius: 12px;
  padding: 24px 28px;
  text-align: center;
  max-width: 300px;
}
.admin-confirm-title {
  font-family: 'Inter', sans-serif;
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--text-primary);
  margin-bottom: 6px;
}
.admin-confirm-sub {
  font-family: 'Inter', sans-serif;
  font-size: 0.76rem;
  color: var(--peat-light);
  margin-bottom: 18px;
  line-height: 1.4;
}
.admin-confirm-actions { display: flex; gap: 10px; justify-content: center; }
.admin-delete-confirm-btn {
  padding: 8px 18px;
  background: rgba(226,75,74,0.15);
  border: 0.5px solid rgba(226,75,74,0.5);
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--danger);
  cursor: pointer;
}
.admin-cancel-btn {
  padding: 8px 18px;
  background: none;
  border: 0.5px solid var(--border);
  border-radius: 6px;
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  color: var(--text-secondary);
  cursor: pointer;
}

.access-denied {
  padding: 32px 24px;
}
.access-denied-title {
  font-family: 'Inter', sans-serif;
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--danger);
  margin-bottom: 12px;
}
.access-denied-body {
  font-family: 'Inter', sans-serif;
  font-size: 0.76rem;
  color: var(--peat-light);
  line-height: 1.7;
  text-align: left;
}
.access-denied-body strong { color: var(--amber-light); }
.access-denied-body code {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  background: rgba(200,130,42,0.1);
  padding: 1px 5px;
  border-radius: 3px;
  color: var(--amber);
}
.access-denied-body em { color: var(--text-secondary); font-style: normal; }

</style>
