<template>
  <div class="modal-backdrop open" ref="rootEl" role="dialog" aria-modal="true" :aria-label="t.scanBottle" @click.self="requestClose">
    <div class="modal scan-modal">

      <div class="modal-header">
        <div class="modal-title">{{ t.scanBottle }}</div>
        <button class="modal-close" :aria-label="t.close" :disabled="saving" @click="requestClose"><XIcon :size="14" aria-hidden="true" /></button>
      </div>

      <!-- Step 1: pick image -->
      <div v-if="step === 'pick'">
        <div class="scan-source-panel">
          <div class="scan-source-grid">
            <button type="button" class="scan-source-card" :disabled="quotaReached" @click="openGallery">
              <div class="scan-source-icon"><ImagesIcon :size="24" /></div>
              <div class="scan-source-label">{{ t.gallery }}</div>
              <div class="scan-source-copy">{{ t.photoLibraryCopy }}</div>
            </button>

            <button type="button" class="scan-source-card" :disabled="quotaReached" @click="openCamera">
              <div class="scan-source-icon"><CameraIcon :size="24" /></div>
              <div class="scan-source-label">{{ t.takePhoto }}</div>
              <div class="scan-source-copy">{{ t.nativeCameraCopy }}</div>
            </button>
          </div>
        </div>
        <div v-if="quotaReached" class="scan-quota scan-quota--exceeded" role="alert">{{ t.dailyLimitReached(DAILY_CAP) }}</div>
        <div v-else-if="quotaUnknown" class="scan-quota">{{ t.scanQuotaUnknown }}</div>
        <div v-else class="scan-quota">{{ t.scansRemaining(Math.max(0, DAILY_CAP - scansToday), DAILY_CAP) }}</div>

        <input ref="galleryInput" type="file" accept="image/*" style="display:none" @change="onFileChange" />
        <input ref="cameraInput" type="file" accept="image/*" capture="environment"
          style="display:none" @change="onFileChange" />
        <CameraCaptureModal
          v-model="showCameraModal"
          :title="t.scanBottle"
          :subtitle="t.cameraBottleSubtitle"
          @captured="loadFile"
          @fallback="openCameraPickerFallback"
        />
      </div>

      <!-- Step 2: preview + confirm -->
      <div v-else-if="step === 'preview'">
        <img :src="previewSrc" class="scan-preview" :alt="t.scanPreviewAlt">
        <div class="scan-actions">
          <button class="btn-auth" :disabled="!imageReady" :aria-busy="!imageReady" @click="analyse">{{ imageReady ? t.identifyWhisky : t.preparingPhoto }}</button>
          <button class="btn-cancel" @click="reset">{{ t.retake }}</button>
        </div>
      </div>

      <!-- Step 3: analysing -->
      <div v-else-if="step === 'loading'" class="scan-loading" role="status">
        <div class="scan-spinner" aria-hidden="true"></div>
        <div class="scan-loading-text">{{ t.analysingBottle }}</div>
        <div class="scan-loading-sub">{{ t.scanAnalysingSub }}</div>
        <button class="btn-cancel scan-cancel" @click="cancelScan">{{ t.cancel }}</button>
      </div>

      <!-- Step 4: result -->
      <div v-else-if="step === 'result'">

        <!-- Identified header -->
        <div class="scan-result-header">
          <CheckIcon :size="14" class="scan-tick" /> {{ t.whiskyIdentified }}
        </div>

        <!-- Scanned data — always visible for review -->
        <div v-if="Object.keys(displayResult).length" class="scan-fields">
          <div class="scan-field" v-if="displayResult.name">
            <span class="scan-field-lbl">{{ t.name }}</span>
            <span class="scan-field-val">{{ displayResult.name }}</span>
          </div>
          <div class="scan-field" v-if="displayResult.distillery">
            <span class="scan-field-lbl">{{ t.distillery }}</span>
            <span class="scan-field-val">{{ displayResult.distillery }}</span>
          </div>
          <div class="scan-field" v-if="displayResult.origin">
            <span class="scan-field-lbl">{{ t.country }}</span>
            <span class="scan-field-val">{{ displayResult.origin }}</span>
          </div>
          <div class="scan-field" v-if="displayResult.type">
            <span class="scan-field-lbl">{{ t.style }}</span>
            <span class="scan-field-val">{{ t.types?.[displayResult.type] || displayResult.type }}</span>
          </div>
          <div class="scan-field" v-if="displayResult.age">
            <span class="scan-field-lbl">{{ t.ageMaturation }}</span>
            <span class="scan-field-val">{{ displayResult.age }}</span>
          </div>
        </div>

        <!-- Catalogue picked — show locked card -->
        <div v-if="cataloguePicked" class="scan-picked-card">
          <div class="scan-picked-thumb">
            <img v-if="cataloguePicked.photo_url" :src="cataloguePicked.photo_url" :alt="cataloguePicked.name" class="scan-picked-img">
            <div v-else class="scan-picked-placeholder"><GlassWaterIcon :size="32" /></div>
          </div>
          <div class="scan-picked-info">
            <div class="scan-picked-name">{{ cataloguePicked.name }}</div>
            <div class="scan-picked-meta">{{ cataloguePicked.distillery }} · {{ cataloguePicked.country }}</div>
          </div>
          <button type="button" class="scan-picked-change" :aria-label="t.changeWhisky" :title="t.changeWhisky" @click="cataloguePicked = null">↩</button>
        </div>

        <!-- Catalogue matches -->
        <template v-else>
          <div v-if="catalogue.searching.value" class="scan-cat-searching" role="status">{{ t.searching || 'Searching catalogue…' }}</div>
          <div v-else-if="catalogue.searchError.value" class="scan-cat-none" role="alert">{{ t.loadFailed }}</div>
          <template v-else-if="catalogue.results.value.length">
            <div class="scan-cat-hint">{{ t.scanMatchHint || 'Select the matching bottle:' }}</div>
            <div class="scan-cat-list">
              <button
                v-for="item in catalogue.results.value"
                :key="item.id"
                type="button"
                class="cs-item"
                @click="cataloguePicked = item"
              >
                <div class="cs-thumb">
                  <img v-if="item.photo_url" :src="item.photo_url" :alt="item.name" class="cs-img" loading="lazy" decoding="async">
                  <div v-else class="cs-img-placeholder"><GlassWaterIcon :size="32" /></div>
                </div>
                <div class="cs-info">
                  <div class="cs-name">{{ item.name }}</div>
                  <div class="cs-meta">
                    <span v-if="item.distillery">{{ item.distillery }}</span>
                    <span v-if="item.country" class="cs-dot">·</span>
                    <span v-if="item.country">{{ item.country }}</span>
                    <span v-if="item.type" class="cs-badge" :class="`type-${item.type}`">{{ t.types?.[item.type] }}</span>
                  </div>
                  <div class="cs-sub" v-if="item.age || item.abv">
                    <span v-if="item.age">{{ item.age }}</span>
                    <span v-if="item.age && item.abv" class="cs-dot">·</span>
                    <span v-if="item.abv">{{ item.abv }}</span>
                  </div>
                </div>
                <span class="cs-arrow" aria-hidden="true">›</span>
              </button>
            </div>
          </template>
          <div v-else class="scan-cat-none">{{ t.scanNoMatch || 'No catalogue match — will save with scanned data.' }}</div>
        </template>

        <!-- Your own take: rate and jot a note before saving (journal only) -->
        <div v-if="props.list === 'journal'" class="scan-tasting">
          <div class="scan-tasting-lbl" id="scan-rating-lbl">{{ t.rating }}</div>
          <div class="scan-stars" role="group" aria-labelledby="scan-rating-lbl">
            <button
              v-for="n in 5" :key="n"
              type="button"
              class="scan-star"
              :class="{ filled: n <= rating }"
              :aria-label="t.rateN(n)"
              :aria-pressed="rating === n"
              @click="rating = rating === n ? 0 : n"
            ><StarIcon :size="22" aria-hidden="true" /></button>
          </div>
          <label class="scan-tasting-lbl" for="scan-notes">{{ t.personalNotes }}</label>
          <textarea id="scan-notes" v-model="notes" class="scan-notes" rows="2" :placeholder="t.notesPlaceholder"></textarea>
        </div>

        <!-- Actions -->
        <div class="scan-actions">
          <button class="btn-auth" :disabled="saving" @click="reviewAndEdit">
            {{ t.reviewAndAdd || 'Review & add details' }}
          </button>
          <button class="btn-cancel" :disabled="saving" @click="save">
            {{ saving ? t.saving : t.addToList(props.list) }}
          </button>
          <button class="btn-cancel" @click="reset">{{ t.scanAgain }}</button>
        </div>
      </div>

      <!-- Error -->
      <div v-else-if="step === 'error'" class="scan-error" role="alert">
        <div class="scan-error-icon"><AlertTriangleIcon :size="32" /></div>
        <div class="scan-error-msg">{{ errorMsg }}</div>
        <button class="btn-cancel scan-error-retry" @click="reset">{{ t.tryAgain }}</button>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { DEFAULTS, ATTRS } from '../lib/constants.js'
import { sb } from '../lib/supabase.js'
import { currentUser } from '../composables/useAuth.js'
import { compressImage } from '../utils/compressImage.js'
import { useI18n } from '../composables/useI18n.js'
import { useDialog } from '../composables/useDialog.js'
import { useCatalogue, cleanSearchQuery } from '../composables/useCatalogue.js'
import { useWhiskies, localDateISO } from '../composables/useWhiskies.js'
import { usePhoto } from '../composables/usePhoto.js'
import CameraCaptureModal from './CameraCaptureModal.vue'
import {
  Camera as CameraIcon, GlassWater as GlassWaterIcon,
  Images as ImagesIcon,
  Check as CheckIcon,
  Star as StarIcon,
  X as XIcon,
  AlertTriangle as AlertTriangleIcon
} from 'lucide-vue-next'
import { useToast } from '../composables/useToast.js'
import { track } from '../lib/analytics.js'

const emit = defineEmits(['close', 'saved'])

const props = defineProps({ list: { type: String, default: 'journal' } })

const { t } = useI18n()
const { insertWhisky } = useWhiskies()
const { pendingBlob, uploadPhoto } = usePhoto()
const { toast } = useToast()
const catalogue = useCatalogue()

const saving         = ref(false)
const rating         = ref(0)
const notes          = ref('')
const imageReady     = ref(false)   // compressed and ready to send
let scanAbort = null                // AbortController for the in-flight scan
const cataloguePicked = ref(null)  // set when user picks from catalogue matches

const rootEl = ref(null)
useDialog(rootEl, { onClose: requestClose })

// Closing during analyse aborts the request; closing during save is ignored
// so an in-flight insert can still report its result instead of vanishing.
function requestClose() {
  if (saving.value) return
  if (scanAbort) {
    scanAbort.abort()
    scanAbort = null
  }
  emit('close')
}

onBeforeUnmount(() => {
  // Drop any pending request/compression so a late result can't write state
  // into an unmounted component or burn quota after the user left.
  if (scanAbort) {
    scanAbort.abort()
    scanAbort = null
  }
  loadToken++
})

const DAILY_CAP = 20

// ── Model selection ───────────────────────────────────────────────────────────
const ACTIVE_MODEL = 'gemma'
const MODEL_LABELS = {
  gemma:  'Gemma 4 26B',
  gemini: 'Gemini 3.1 Flash Lite',
}

const step       = ref('pick')
const previewSrc = ref(null)
const imageFile  = ref(null)   // kept for Gemma upload
const imageB64   = ref(null)   // kept for Gemini inline
const imageMime  = ref('image/jpeg')
const result     = ref({})
const errorMsg   = ref('')
const galleryInput = ref(null)
const cameraInput  = ref(null)
const showCameraModal = ref(false)
const scansToday = ref(0)
const quotaUnknown = ref(false)
// Generation token for loadFile(): a retake must not be overwritten by an
// earlier photo whose compression finishes later.
let loadToken = 0

const EDGE_FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/gemini-proxy`

// ── Quota tracking ────────────────────────────────────────────────────────────

const quotaReached = computed(() => scansToday.value >= DAILY_CAP)

async function fetchScansToday() {
  if (!currentUser.value?.id) return
  const today = new Date().toISOString().split('T')[0]
  try {
    const { count, error } = await sb
      .from('scan_log')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', currentUser.value.id)
      .gte('created_at', today)
    if (error) throw error
    quotaUnknown.value = false
    scansToday.value = count ?? 0
  } catch (e) {
    console.error('[Scan] could not load daily quota:', e)
    // Don't claim the full daily allowance when the count couldn't be read.
    quotaUnknown.value = true
  }
}

// The edge function records each scan in scan_log (source of truth for the
// quota); the client only mirrors it locally so the counter updates instantly.
async function incrementScans() {
  scansToday.value += 1
}

fetchScansToday()

// ── Display ───────────────────────────────────────────────────────────────────

const displayResult = computed(() => {
  const r = result.value
  const out = {}
  if (r.name)       out.name       = r.name
  if (r.distillery) out.distillery = r.distillery
  if (r.origin)     out.origin     = r.origin
  if (r.type)       out.type       = r.type
  if (r.age)        out.age        = r.age
  return out
})

function reset() {
  loadToken++   // invalidate any pending FileReader/compression from the previous take
  step.value       = 'pick'
  previewSrc.value = null
  imageFile.value  = null
  imageB64.value   = null
  result.value     = {}
  errorMsg.value   = ''
  cataloguePicked.value = null
  catalogue.clear()   // no stale matches from the previous scan
  imageReady.value = false
  rating.value     = 0
  notes.value      = ''
}

function cancelScan() {
  scanAbort?.abort()
  scanAbort = null
  step.value = 'preview'
}

// ── File loading ──────────────────────────────────────────────────────────────

function onFileChange(e) {
  const file = e.target.files[0]
  if (file) loadFile(file)
  e.target.value = ''
}

function loadFile(file) {
  const token = ++loadToken
  imageReady.value = false
  imageMime.value = 'image/jpeg' // always JPEG after compression
  const reader = new FileReader()
  reader.onload = (ev) => { if (token === loadToken) previewSrc.value = ev.target.result }
  reader.readAsDataURL(file)

  // Compress to max 1024px / 0.82 quality before sending to AI
  // This significantly reduces token usage while keeping labels readable
  compressImage(file, 1024, 0.82).then(({ blob, dataUrl, kb }) => {
    if (token !== loadToken) return   // a newer take replaced this one
    imageFile.value = new File([blob], 'scan.jpg', { type: 'image/jpeg' })
    imageB64.value  = dataUrl.split(',')[1]
    imageReady.value = true
    console.debug(`[scan] compressed to ${kb}KB`)
  }).catch((e) => {
    if (token !== loadToken) return
    console.error('[scan] image compression failed:', e)
    errorMsg.value = e?.message || t.value.imageProcessing
    step.value = 'error'
  })

  step.value = 'preview'
}

function openGallery() {
  galleryInput.value?.click()
}

function openCamera() {
  if (navigator?.mediaDevices?.getUserMedia) {
    showCameraModal.value = true
    return
  }
  openCameraPickerFallback()
}

function openCameraPickerFallback() {
  showCameraModal.value = false
  toast(t.value.cameraPickerFallback)
  cameraInput.value?.click()
}

// The extraction prompt lives server-side (supabase/functions/_shared/gemini-guard.ts)
// so the proxy can't be used as a general-purpose Gemini endpoint.

// ── API calls ─────────────────────────────────────────────────────────────────

async function edgeCall(body) {
  const { data: { session } } = await sb.auth.getSession()
  if (!session) throw new Error(t.value.scanErrGeneric)
  const res = await fetch(EDGE_FN_URL, {
    method:  'POST',
    signal:  scanAbort?.signal,
    headers: {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(body),
  })
  let data
  try { data = await res.json() } catch { data = {} }
  if (!res.ok) handleApiError(res.status, data)
  return data
}

async function callGemma() {
  const binary = await imageFile.value.arrayBuffer()
  const bytes  = new Uint8Array(binary)
  let b64str   = ''
  const chunk  = 8192
  for (let i = 0; i < bytes.length; i += chunk) {
    b64str += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  const b64 = btoa(b64str)

  const { text } = await edgeCall({
    action: 'generate-inline', model: 'gemma-4-26b-a4b-it',
    imageB64: b64, imageMime: imageMime.value,
  })
  return text || ''
}

function handleApiError(status, data) {
  const msg = data.error?.message || data.error || 'API error'

  // Detailed log for developers — includes full payload
  console.error('[Scan] API error', {
    model:   MODEL_LABELS[ACTIVE_MODEL],
    status,
    message: msg,
    detail:  data,
  })

  // User-facing messages — simplified, no internal detail
  const lowerMsg = String(msg).toLowerCase()
  // A 400 about the image is fixable by the user (clearer photo), not a config error.
  if (status === 400 && /image|decode|mime|media/.test(lowerMsg))
    throw new Error(t.value.scanErrLabel)
  if (status === 400 || status === 403)
    throw new Error(t.value.scanErrConfig)
  if (status === 429 || lowerMsg.includes('quota'))
    throw new Error(t.value.scanErrQuota)
  if (status === 503 || status === 500)
    throw new Error(t.value.scanErrModel)
  throw new Error(t.value.scanErrGeneric)
}

// ── Parse & build result ──────────────────────────────────────────────────────

function parseModelText(text) {
  // Strip markdown fences the model sometimes wraps output in
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/,       '')
    .trim()

  if (!cleaned) {
    console.warn('[Scan] parseModelText: empty response from model')
    throw new Error(t.value.scanErrLabel)
  }

  // Check for safety refusals (no JSON braces + refusal keywords)
  const lc = cleaned.toLowerCase()
  if (!cleaned.includes('{') &&
      (lc.includes('cannot') || lc.includes('sorry') || lc.includes('unable') ||
       lc.includes('i can') || lc.includes('alcohol') || lc.includes('policy'))) {
    console.warn('[Scan] parseModelText: model refusal —', cleaned.slice(0, 200))
    throw new Error(t.value.scanErrLabel)
  }

  // Primary path: find a JSON object in the response
  const match = cleaned.match(/\{[\s\S]*\}/)
  if (match) {
    let jsonStr = match[0]
    // Try to fix truncated JSON by completing it
    try { return JSON.parse(jsonStr) } catch {
      // Try adding missing closing braces
      const openCount = (jsonStr.match(/\{/g) || []).length
      const closeCount = (jsonStr.match(/\}/g) || []).length
      const missing = openCount - closeCount
      if (missing > 0) {
        jsonStr += '}'.repeat(missing)
        try { return JSON.parse(jsonStr) } catch { /* continue */ }
      }
      // Try extracting partial fields
      const fields = ['name','distillery','origin','type','age','abv','nose','palate','notes','dulzor','ahumado','cuerpo','frutado','especiado']
      const result = {}
      for (const f of fields) {
        const m = jsonStr.match(new RegExp(`"${f}"\\s*:\\s*"?([^",}]*)`))
        if (m) result[f] = m[1]
      }
      if (Object.keys(result).length > 0) {
        console.warn('[Scan] parseModelText: recovered partial JSON —', result)
        return result
      }
      console.warn('[Scan] parseModelText: JSON parse failed on —', jsonStr.slice(0, 300))
    }
  }

  // Fallback: model returned markdown/bullet format instead of JSON — extract key: value pairs
  // Handles lines like "* Name: GlenAllachie 12 Year Old" or "- Age: 12 Years Old"
  console.warn('[Scan] parseModelText: no valid JSON, attempting markdown extraction from —', cleaned.slice(0, 300))
  const extract = (keys) => {
    for (const key of keys) {
      const re = new RegExp('(?:^|\\n)[\\*\\-\\|]?\\s*\\**' + key + '\\**\\s*[:\\|]\\s*(.+)', 'i')
      const m = cleaned.match(re)
      if (m) return m[1].replace(/\*+/g, '').trim()
    }
    return ''
  }
  const extractInt = (keys, fallback) => {
    const v = parseInt(extract(keys), 10)
    return isNaN(v) ? fallback : Math.min(5, Math.max(0, v))
  }

  const recovered = {
    name:       extract(['name', 'whisky name', 'bottle']),
    distillery: extract(['distillery']),
    origin:     extract(['origin', 'region', 'country']),
    type:       extract(['type', 'style', 'category']),
    age:        extract(['age', 'age statement', 'maturation']),
    abv:        extract(['abv', 'alcohol', 'strength']),
    nose:       extract(['nose', 'aroma']),
    palate:     extract(['palate', 'taste', 'flavour', 'flavor']),
    notes:      extract(['notes', 'other', 'details', 'finish']),
    dulzor:     extractInt(['dulzor', 'sweetness'],  2),
    ahumado:    extractInt(['ahumado', 'smokiness'], 1),
    cuerpo:     extractInt(['cuerpo', 'body'],       3),
    frutado:    extractInt(['frutado', 'fruitiness'],2),
    especiado:  extractInt(['especiado', 'spiciness'],2),
  }

  if (!recovered.name) {
    console.warn('[Scan] parseModelText: markdown extraction also failed')
    throw new Error(t.value.scanErrLabel)
  }

  console.info('[Scan] parseModelText: recovered from markdown format —', recovered.name)
  return recovered
}

// ── Main analyse ──────────────────────────────────────────────────────────────

async function analyse() {
  track('scan_started', {})
  if (!imageB64.value || !imageFile.value) {
    errorMsg.value = t.value.imageProcessing
    step.value = 'error'
    return
  }
  if (quotaReached.value) {
    track('scan_quota_hit', {})
    errorMsg.value = t.value.dailyLimitReached(DAILY_CAP)
    step.value = 'error'
    return
  }

  step.value = 'loading'
  const abort = new AbortController()
  scanAbort = abort
  // Don't leave the spinner up forever on a dead connection.
  const timeout = setTimeout(() => abort.abort('timeout'), 45000)
  try {
    const text = await callGemma()
    // Diagnostic: always log raw model output so response format issues are visible in console
    console.debug('[Scan] raw model response', { model: MODEL_LABELS[ACTIVE_MODEL], length: text.length, preview: text.slice(0, 300) })
    if (abort.signal.aborted) return
    const parsed = parseModelText(text)

    const abv = parsed.abv || ''
    result.value = {
      name:       parsed.name       || '',
      distillery: parsed.distillery || '',
      origin:     parsed.origin     || '',
      type:       parsed.type       || 'scotch',
      age:        parsed.age        ? `${parsed.age}${abv ? ' · ' + abv : ''}` : abv,
      abv,
      nose:       parsed.nose       || '',
      palate:     parsed.palate     || '',
      notes:      parsed.notes      || '',
      dulzor:     parsed.dulzor     ?? DEFAULTS.dulzor,
      ahumado:    parsed.ahumado    ?? DEFAULTS.ahumado,
      cuerpo:     parsed.cuerpo     ?? DEFAULTS.cuerpo,
      frutado:    parsed.frutado    ?? DEFAULTS.frutado,
      especiado:  parsed.especiado  ?? DEFAULTS.especiado,
    }
    track('scan_completed', { catalogueAvailable: cataloguePicked.value != null })
    step.value = 'result'
    await incrementScans()

    // Auto-search catalogue — try name first, fall back to distillery if no results
    cataloguePicked.value = null
    const q = cleanSearchQuery(result.value.name || '')
    if (q.length >= 2) {
      await catalogue.search(q)
    }
    // If no matches found via name, try distillery
    if (!catalogue.results.value.length && result.value.distillery) {
      await catalogue.search(result.value.distillery)
    }

  } catch (e) {
    // User pressed Cancel: stay on the preview, nothing to report.
    if (abort.signal.aborted && abort.signal.reason !== 'timeout') return
    // Log full error details to console for debugging
    console.error('[Scan] analyse() failed', {
      model:   MODEL_LABELS[ACTIVE_MODEL],
      message: e.message,
      stack:   e.stack,
    })
    // Show a clean message on screen — avoid exposing internal detail
    const knownMsgs = [
      t.value.scanErrConfig,
      t.value.scanErrQuota,
      t.value.scanErrModel,
      t.value.scanErrGeneric,
      t.value.scanErrLabel,
    ]
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false
    const networkFailure = offline || abort.signal.aborted || e instanceof TypeError
    errorMsg.value = knownMsgs.includes(e.message)
      ? e.message
      : (networkFailure ? t.value.scanErrNetwork : t.value.scanErrIdentify)
    step.value = 'error'
  } finally {
    clearTimeout(timeout)
    if (scanAbort === abort) scanAbort = null
  }
}

// Upload the user's own bottle photo. Failures are reported to the caller so
// a saved entry missing its photo is never silent.
async function uploadScanPhoto(id) {
  if (!imageFile.value) return { url: null, failed: false }
  try {
    const { blob } = await compressImage(imageFile.value, 600, 0.78)
    pendingBlob.value = blob
    return { url: await uploadPhoto(id), failed: false }
  } catch (e) {
    console.error('[Scan] photo upload failed (saving without photo):', e)
    return { url: null, failed: true }
  }
}

function reviewAndEdit() {
  const picked = cataloguePicked.value
  emit('identified', {
    name:       picked?.name        || result.value.name        || '',
    distillery: picked?.distillery  || result.value.distillery  || '',
    origin:     picked?.country     || result.value.origin      || '',
    region:     picked?.region      || '',
    type:       picked?.type        || result.value.type        || 'other',
    age:        picked?.age         || result.value.age         || '',
    abv:        picked?.abv         || result.value.abv         || '',
    price:      picked?.price_band  || '',
    nose:       picked?.nose        || result.value.nose        || '',
    palate:     picked?.palate      || result.value.palate      || '',
    notes:      props.list === 'journal' ? notes.value.trim() : '',
    rating:     props.list === 'journal' ? rating.value : 0,
    list:       props.list,
    ...Object.fromEntries(ATTRS.map(a => [a, picked?.[a] ?? result.value[a] ?? DEFAULTS[a]])),
    __scanFile: imageFile.value || undefined,
  })
}

async function save() {
  if (saving.value) return
  saving.value = true
  try {
    const id = Date.now()
    const picked = cataloguePicked.value
    const isJournal = props.list === 'journal'
    // Prefer the catalogue photo when a catalogue entry was picked; otherwise
    // keep the user's own captured photo (journal and wishlist alike).
    let photoUrl = picked?.photo_url || null
    let photoFailed = false
    if (!photoUrl) {
      const upload = await uploadScanPhoto(id)
      photoUrl = upload.url
      photoFailed = upload.failed
    }

    const record = await insertWhisky({
      id,
      name:         picked?.name        || result.value.name        || '',
      distillery:   picked?.distillery  || result.value.distillery  || '',
      origin:       picked?.country     || result.value.origin      || '',
      region:       picked?.region      || '',
      type:         picked?.type        || result.value.type        || 'other',
      age:          picked?.age         || result.value.age         || '',
      price:        picked?.price_band  || '',
      photo_url:    photoUrl,
      catalogue_id: picked?.id          || null,
      nose:         picked?.nose        || result.value.nose        || '',
      palate:       picked?.palate      || result.value.palate      || '',
      notes:        isJournal ? notes.value.trim() : '',
      rating:       isJournal ? rating.value : 0,
      date:         localDateISO(),
      list:         props.list,
      ...Object.fromEntries(ATTRS.map(a => [a, picked?.[a] ?? result.value[a] ?? DEFAULTS[a]])),
    })

    emit('close')
    emit('saved', record)
    // After the parent's "added" toast so the missing photo isn't masked.
    if (photoFailed) toast(t.value.photoUploadFailed)
  } catch (e) {
    console.error('[Scan] save failed:', e)
    if (e?.code === 'already-exists') {
      toast('⚠ ' + (e?.message || t.value.alreadyInCollection))
    } else {
      const msg = String(e?.message || '').toLowerCase()
      toast('⚠ ' + (msg.includes('failed to fetch') ? t.value.networkError : t.value.saveFailed))
    }
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.scan-tasting { padding: 4px 20px 0; }
.scan-tasting-lbl {
  display: block;
  font-size: 0.68rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase;
  color: var(--peat-light);
  margin: 10px 0 4px;
}
.scan-stars { display: flex; gap: 2px; }
.scan-star {
  width: 44px; height: 44px;
  display: flex; align-items: center; justify-content: center;
  background: none; border: none; cursor: pointer;
  color: var(--border-hi);
  border-radius: 8px;
}
.scan-star.filled { color: var(--amber-light); }
.scan-star.filled svg { fill: currentColor; }
.scan-notes {
  width: 100%;
  background: var(--bg-input);
  border: 0.5px solid var(--border);
  border-radius: 8px;
  color: var(--text-primary);
  font-family: 'Inter', sans-serif;
  font-size: 1rem;
  padding: 8px 11px;
  outline: none;
  resize: vertical;
}
.scan-notes:focus { border-color: var(--amber); box-shadow: 0 0 0 3px rgba(200,130,42,0.35); }
.scan-source-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.scan-source-panel {
  border: 1.5px dashed var(--border-hi);
  border-radius: 12px;
  padding: 1rem;
  transition: all 0.2s;
  background: var(--bg-card);
}
.scan-source-card {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--bg-input);
  padding: 14px 12px;
  min-height: 128px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  text-align: left;
  transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease;
}
.scan-source-card:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: var(--amber);
  background: rgba(200,130,42,0.05);
}
.scan-source-card:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.scan-source-icon {
  width: 42px;
  height: 42px;
  border-radius: 14px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--amber);
  background: rgba(200,130,42,0.12);
}
.scan-source-label {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--text-primary);
}
.scan-source-copy {
  font-size: 0.78rem;
  line-height: 1.35;
  color: var(--text-muted);
}
.scan-modal { max-width: 420px; padding: 0 1.25rem 1.25rem; }

.scan-quota {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--peat-light);
  text-align: center;
  margin-top: 0.75rem;
}
.scan-quota--exceeded { color: var(--danger); }

.scan-preview {
  width: 100%;
  max-height: 260px;
  object-fit: cover;
  border-radius: 10px;
  border: 0.5px solid var(--border);
  display: block;
  margin-bottom: 1rem;
}

.scan-actions {
  display: flex;
  gap: 10px;
  margin-top: 0.5rem;
}
.scan-actions .btn-auth { flex: 1; margin-top: 0; }

.scan-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 3rem 1rem;
  gap: 1rem;
}
.scan-spinner {
  width: 40px; height: 40px;
  border: 3px solid var(--border);
  border-top-color: var(--amber);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
.scan-loading-text { font-family: 'Inter', sans-serif; font-weight: 600; letter-spacing: -0.01em; font-size: 1.1rem; }
.scan-loading-sub  { font-family: 'JetBrains Mono', monospace; font-size:0.75rem; letter-spacing: 0.15em; text-transform: uppercase; color: var(--peat-light); text-align: center; }
.scan-cancel { margin-top: 0.5rem; }

.scan-result-header {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: var(--success);
  margin-bottom: 1rem;
  display: flex;
  align-items: center;
  gap: 8px;
}
.scan-tick { font-size: 1rem; }

.scan-fields {
  display: flex;
  flex-direction: column;
  gap: 0;
  border: 0.5px solid var(--border);
  border-radius: 10px;
  overflow: hidden;
  margin-bottom: 0.75rem;
}
.scan-field {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 8px 14px;
  border-bottom: 0.5px solid var(--border);
  gap: 1rem;
}
.scan-field:last-child { border-bottom: none; }
.scan-field-lbl {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--peat-light);
  flex-shrink: 0;
}
.scan-field-val {
  font-family: 'Inter', sans-serif;
  font-size: 0.85rem;
  color: var(--text-primary);
  text-align: right;
}

.scan-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 2.5rem 1rem;
  gap: 0.75rem;
}
.scan-error-icon { font-size: 2rem; opacity: 0.4; }
.scan-error-msg  { font-family: 'JetBrains Mono', monospace; font-size:0.75rem; letter-spacing: 0.08em; color: var(--peat-light); text-align: center; line-height: 1.6; }
.scan-error-retry { margin-top: 1rem; }
/* ── Catalogue match styles ── */
.scan-cat-hint {
  font-size: 0.75rem;
  color: var(--text-secondary);
  margin-bottom: 8px;
}
.scan-cat-none {
  font-size: 0.78rem;
  color: var(--text-secondary);
  text-align: center;
  padding: 12px 0;
  font-style: italic;
}
.scan-cat-searching {
  font-size: 0.78rem;
  color: var(--text-secondary);
  text-align: center;
  padding: 12px 0;
}
.scan-cat-list {
  max-height: min(220px, 30vh);
  overflow-y: auto;
  margin-bottom: 12px;
}

/* Picked card */
.scan-picked-card {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--bg-card);
  border: 0.5px solid var(--border);
  border-radius: 10px;
  padding: 10px 12px;
  margin-bottom: 12px;
}
.scan-picked-thumb {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 6px;
  overflow: hidden;
  border: 0.5px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-input);
}
.scan-picked-img { width: 100%; height: 100%; object-fit: contain; }
.scan-picked-placeholder { font-size: 1.2rem; opacity: 0.4; }
.scan-picked-info { flex: 1; min-width: 0; }
.scan-picked-name {
  font-size: 0.88rem;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.scan-picked-meta {
  font-size:0.75rem;
  color: var(--text-secondary);
  margin-top: 2px;
}
.scan-picked-change {
  background: none;
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  font-size: 1rem;
  padding: 8px 12px;
  cursor: pointer;
  opacity: 0.8;
  transition: opacity 0.15s;
  flex-shrink: 0;
}
.scan-picked-change:hover { opacity: 1; }

/* cs-* item styles for catalogue list */
.cs-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 6px;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s;
  background: none;
  border: none;
  width: 100%;
  text-align: left;
  font: inherit;
  color: inherit;
}
.cs-item:hover { background: var(--bg-card); }
.cs-thumb {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 6px;
  overflow: hidden;
  border: 0.5px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-input);
}
.cs-img { width: 100%; height: 100%; object-fit: contain; }
.cs-img-placeholder { font-size: 1rem; opacity: 0.4; }
.cs-info { flex: 1; min-width: 0; }
.cs-name {
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cs-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  font-size:0.75rem;
  color: var(--text-secondary);
}
.cs-dot { opacity: 0.6; }
.cs-sub { font-size:0.75rem; color: var(--text-secondary); margin-top: 1px; }
.cs-badge {
  font-family: 'JetBrains Mono', monospace;
  font-size:0.75rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 1px 5px;
  border-radius: 20px;
}
.cs-arrow { color: var(--text-secondary); opacity: 0.25; font-size: 1.1rem; flex-shrink: 0; }

@media (max-width: 420px) {
  .scan-source-grid { grid-template-columns: 1fr; }
}

</style>
