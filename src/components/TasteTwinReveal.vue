<template>
  <div class="modal-backdrop open" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.tasteMilestoneTitle" @click.self="$emit('close')">
    <div class="modal modal--xs">
      <div class="modal-header">
        <div class="modal-title">{{ t.tasteMilestoneTitle }}</div>
        <button class="modal-close" :aria-label="t.close" @click="$emit('close')"><XIcon :size="14" aria-hidden="true" /></button>
      </div>
      <div class="reveal-body">
        <div class="reveal-icon" aria-hidden="true"><UsersIcon :size="20" /></div>
        <template v-if="isPrivate">
          <p class="reveal-copy">{{ t.tastePrivateIntro }}</p>
          <p class="reveal-optin-note">{{ t.tasteMilestoneText }}</p>
          <div class="modal-actions reveal-actions">
            <button class="btn-save" @click="$emit('open-twins')">
              <SparklesIcon :size="14" /> {{ t.tasteEnableDiscovery }}
            </button>
            <button class="btn-cancel" @click="$emit('close')">{{ t.notNow }}</button>
          </div>
        </template>
        <template v-else>
          <p class="reveal-copy">{{ t.tasteMilestoneText }}</p>
          <TasteMatchCard
            v-if="topMatch"
            :match="topMatch"
            :show-dismiss="false"
            @preview="previewOpen = true"
          />
          <p v-else class="reveal-empty" role="status">{{ loading ? t.loading : (loadError ? t.tasteMatchesLoadFailed : t.tasteNoMatchesYet) }}</p>
          <div class="modal-actions reveal-actions">
            <button class="btn-save" @click="$emit('open-twins')">
              <SparklesIcon :size="14" /> {{ topMatch ? t.tasteMeetTwins : t.tasteFirstTwin }}
            </button>
            <button class="btn-cancel" @click="$emit('close')">{{ t.notNow }}</button>
          </div>
        </template>
      </div>
    </div>

    <TastePalatePreview
      v-if="previewOpen && topMatch"
      :candidate-id="topMatch.user_id"
      :match="topMatch"
      @close="previewOpen = false"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { X as XIcon, Users as UsersIcon, Sparkles as SparklesIcon } from 'lucide-vue-next'
import { useI18n } from '../composables/useI18n.js'
import { useDialog } from '../composables/useDialog.js'
import { useTasteMatches } from '../composables/useTasteMatches.js'
import TasteMatchCard from './TasteMatchCard.vue'
import TastePalatePreview from './TastePalatePreview.vue'

const emit = defineEmits(['close', 'open-twins'])
const { t } = useI18n()
const { tasteMatches, discoveryMode, loadMatches } = useTasteMatches()

const rootEl = ref(null)
useDialog(rootEl, { onClose: () => emit('close') })

const loading = ref(false)
const loadError = ref(false)
const previewOpen = ref(false)
const isPrivate = computed(() => discoveryMode.value === 'private')
const topMatch = computed(() => tasteMatches.value.find(m => m.kind !== 'opposite') || tasteMatches.value[0] || null)

onMounted(async () => {
  if (discoveryMode.value === 'private') return
  loading.value = true
  loadError.value = false
  try {
    await loadMatches()
  } catch (e) {
    console.error('TasteTwinReveal loadMatches failed:', e)
    loadError.value = true
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.reveal-body { padding: 18px 20px 20px; }
.reveal-icon { width: 44px; height: 44px; margin: 0 auto 12px; border-radius: 50%; border: 0.5px solid var(--border-hi); background: rgba(200,130,42,0.12); color: var(--amber); display: flex; align-items: center; justify-content: center; }
.reveal-copy { margin: 0 0 14px; color: var(--text-secondary); line-height: 1.55; text-align: center; }
.reveal-optin-note { margin: -4px 0 14px; color: var(--peat-light); font-size: 0.8rem; line-height: 1.5; text-align: center; }
.reveal-empty { color: var(--peat-light); font-style: italic; text-align: center; margin: 0 0 6px; }
.reveal-actions { margin-top: 0.9rem; }
</style>
