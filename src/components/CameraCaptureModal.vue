<template>
  <Teleport v-if="modelValue" to="body">
    <div class="camera-capture-backdrop" @click.self="close">
      <div class="camera-capture-modal" ref="modalRef" role="dialog" aria-modal="true" :aria-label="title">
        <div class="camera-capture-head">
          <div>
            <div class="camera-capture-title">{{ title }}</div>
            <div class="camera-capture-subtitle">{{ subtitle }}</div>
          </div>
          <button type="button" class="camera-capture-close" ref="closeBtn" @click="close" :aria-label="t.cameraCloseAria">
            <XIcon :size="18" />
          </button>
        </div>

        <div class="camera-capture-stage" :class="{ 'is-error': !!errorMsg }">
          <video
            v-show="!errorMsg"
            ref="videoRef"
            class="camera-capture-video"
            :aria-label="title"
            autoplay
            playsinline
            muted
            @loadedmetadata="videoReady = true"
          ></video>
          <div v-if="!errorMsg && starting" class="camera-capture-status" role="status">{{ t.cameraOpening }}</div>
          <div v-else-if="errorMsg" class="camera-capture-status" role="alert">{{ errorMsg }}</div>
        </div>

        <div class="camera-capture-actions">
          <button
            v-if="!errorMsg"
            type="button"
            class="camera-capture-button primary"
            :disabled="starting || !videoReady"
            @click="capturePhoto"
          >
            {{ t.cameraCapture }}
          </button>
          <button
            v-else
            type="button"
            class="camera-capture-button primary"
            @click="emit('fallback')"
          >
            {{ t.cameraUsePicker }}
          </button>
          <button type="button" class="camera-capture-button" @click="close">{{ t.cancel }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { X as XIcon } from 'lucide-vue-next'
import { useI18n } from '../composables/useI18n.js'
import { pushDialog, visibleFocusables } from '../composables/useDialog.js'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  title: { type: String, default: 'Take photo' },
  subtitle: { type: String, default: 'Use your device camera to capture a photo.' },
})

const emit = defineEmits(['update:modelValue', 'captured', 'fallback'])
const { t } = useI18n()

const videoRef = ref(null)
const modalRef = ref(null)
const closeBtn = ref(null)
const streamRef = ref(null)
const starting = ref(false)
const videoReady = ref(false)
const errorMsg = ref('')

let popDialog = null
let previouslyFocused = null
// Generation token: a getUserMedia() promise that resolves after the modal
// closed or reopened must stop its stream instead of leaking a live camera.
let generation = 0

watch(() => props.modelValue, async (isOpen) => {
  if (isOpen) {
    previouslyFocused = document.activeElement
    await nextTick()
    popDialog = pushDialog(() => modalRef.value, close)
    const focusTarget = closeBtn.value || visibleFocusables(modalRef.value || document.createElement('div'))[0]
    if (focusTarget) focusTarget.focus()
    await startCamera()
  } else {
    if (popDialog) { popDialog(); popDialog = null }
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') previouslyFocused.focus()
    previouslyFocused = null
    stopCamera()
    errorMsg.value = ''
  }
}, { immediate: true })

onBeforeUnmount(() => {
  if (popDialog) { popDialog(); popDialog = null }
  stopCamera()
})

async function startCamera() {
  if (streamRef.value && videoRef.value?.srcObject) {
    starting.value = false
    return
  }

  if (!navigator?.mediaDevices?.getUserMedia) {
    errorMsg.value = t.value.cameraNotSupported
    return
  }

  starting.value = true
  errorMsg.value = ''
  stopCamera()
  const gen = generation

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1600 },
        height: { ideal: 1600 },
      },
      audio: false,
    })

    // Modal closed/reopened (or unmounted) while permission was pending.
    if (gen !== generation || !props.modelValue) {
      stream.getTracks().forEach(track => track.stop())
      return
    }

    streamRef.value = stream
    if (videoRef.value) {
      videoRef.value.srcObject = stream
      await videoRef.value.play().catch((err) => {
        if (err?.name !== 'AbortError' && gen === generation) {
          errorMsg.value = t.value.cameraUnavailable
        }
      })
    }
  } catch (error) {
    console.error('[camera] failed to start stream', error)
    if (gen === generation) errorMsg.value = t.value.cameraUnavailable
  } finally {
    if (gen === generation) starting.value = false
  }
}

function stopCamera() {
  generation++
  streamRef.value?.getTracks().forEach(track => track.stop())
  streamRef.value = null
  if (videoRef.value) videoRef.value.srcObject = null
  videoReady.value = false
}

function close() {
  emit('update:modelValue', false)
}

function capturePhoto() {
  const video = videoRef.value
  if (!video || !video.videoWidth || !video.videoHeight) {
    // Metadata not ready yet is not a fatal error — the button stays disabled
    // until 'loadedmetadata' fires; just ignore a stray activation.
    return
  }

  // Match the on-screen preview (object-fit: cover) so the saved photo is
  // exactly the framing the user approved.
  const videoWidth = video.videoWidth
  const videoHeight = video.videoHeight
  const rect = video.getBoundingClientRect()
  const targetAspect = rect.width > 0 && rect.height > 0 ? rect.width / rect.height : videoWidth / videoHeight
  let srcX = 0, srcY = 0, srcW = videoWidth, srcH = videoHeight
  if (videoWidth / videoHeight > targetAspect) {
    srcW = videoHeight * targetAspect
    srcX = (videoWidth - srcW) / 2
  } else {
    srcH = videoWidth / targetAspect
    srcY = (videoHeight - srcH) / 2
  }

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(srcW)
  canvas.height = Math.round(srcH)
  const context = canvas.getContext('2d')
  if (!context) {
    errorMsg.value = t.value.cameraProcessFailed
    return
  }

  context.drawImage(video, srcX, srcY, srcW, srcH, 0, 0, canvas.width, canvas.height)
  canvas.toBlob((blob) => {
    if (!blob) {
      errorMsg.value = t.value.cameraCaptureFailed
      return
    }

    const file = new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' })
    emit('captured', file)
    close()
  }, 'image/jpeg', 0.92)
}
</script>

<style scoped>
.camera-capture-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  background: rgba(12, 12, 12, 0.72);
}
.camera-capture-modal {
  width: min(100%, 420px);
  max-height: calc(100vh - 36px);
  max-height: calc(100dvh - 36px);
  overflow-y: auto;
  border-radius: 20px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.38);
  padding: 16px;
}
.camera-capture-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.camera-capture-title {
  font-size: 1rem;
  font-weight: 700;
  color: var(--text-primary);
}
.camera-capture-subtitle {
  margin-top: 4px;
  font-size: 0.82rem;
  line-height: 1.4;
  color: var(--text-muted);
}
.camera-capture-close {
  width: 40px;
  height: 40px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: border-color 0.15s;
}
.camera-capture-close:hover { border-color: var(--border-hi); }
.camera-capture-stage {
  position: relative;
  margin-top: 14px;
  aspect-ratio: 3 / 4;
  max-height: 58vh;
  max-height: 58dvh;
  min-height: 180px;
  overflow: hidden;
  border-radius: 16px;
  background: #090909;
  border: 1px solid var(--border);
}
/* Landscape phones: keep the capture/cancel buttons on screen. */
@media (orientation: landscape) and (max-height: 520px) {
  .camera-capture-stage { aspect-ratio: auto; height: 38vh; min-height: 120px; }
  .camera-capture-modal { padding: 12px; }
  .camera-capture-actions { margin-top: 10px; }
}
.camera-capture-stage.is-error {
  background: var(--danger-soft);
}
.camera-capture-video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.camera-capture-status {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  text-align: center;
  font-size: 0.9rem;
  color: #f6f1ed;
  background: rgba(9, 9, 9, 0.34);
}
.camera-capture-actions {
  display: flex;
  gap: 10px;
  margin-top: 14px;
}
.camera-capture-button {
  flex: 1;
  min-height: 44px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  color: var(--text-primary);
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.camera-capture-button:hover:not(:disabled) { border-color: var(--border-hi); }
.camera-capture-button.primary {
  border-color: transparent;
  background: var(--amber);
  color: var(--on-amber);
}
.camera-capture-button.primary:hover:not(:disabled) { background: var(--amber-light); }
.camera-capture-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
