import { onMounted, onBeforeUnmount, nextTick } from 'vue'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

// Stack of open dialogs so nested overlays behave: Escape closes the topmost
// only, and Tab is trapped inside the topmost dialog.
const stack = []
let listenerAttached = false

// ── Back-button support ──────────────────────────────────────────────────────
// Each open dialog owns one history entry, so the phone's back button closes
// the topmost dialog instead of leaving the app. The entries keep the current
// URL and vue-router's own state; this listener is registered at module load
// (before the router installs its own) and swallows the pops it handles.
const hasHistory = typeof window !== 'undefined' && !!window.history?.pushState
let ownedEntries = 0     // history entries held by dialogs that are still open
let spareEntries = 0     // entries whose dialog just closed, not yet stepped back
let selfPops = 0         // history.back() calls of ours still in flight
let releaseTimer = null
const waitingForPop = [] // dialogs opened while one of our back() calls is in flight

function pushHistoryFor(entry) {
  if (!hasHistory || entry.hasHistory) return
  // One dialog closing as another opens (save → share prompt): hand the entry
  // over instead of racing a history.back() against a pushState().
  if (spareEntries > 0) {
    spareEntries--
    entry.hasHistory = true
    ownedEntries++
    return
  }
  if (selfPops > 0) {
    if (!waitingForPop.includes(entry)) waitingForPop.push(entry)
    return
  }
  try {
    window.history.pushState({ ...(window.history.state || {}), djDialog: true }, '')
    entry.hasHistory = true
    ownedEntries++
  } catch { /* history unavailable (sandboxed frame) — dialogs still work */ }
}

function flushSpareEntries() {
  releaseTimer = null
  const n = spareEntries
  spareEntries = 0
  // Only step back if the current entry is still ours; if the app navigated
  // elsewhere while the dialog was open, leave that navigation alone.
  if (n === 0 || !window.history.state?.djDialog) return
  selfPops++
  window.history.go(-n)
}

function releaseHistoryFor(entry) {
  const i = waitingForPop.indexOf(entry)
  if (i >= 0) waitingForPop.splice(i, 1)
  if (!entry.hasHistory) return
  entry.hasHistory = false
  ownedEntries = Math.max(0, ownedEntries - 1)
  spareEntries++
  if (!releaseTimer) releaseTimer = setTimeout(flushSpareEntries, 0)
}

function handlePopState(e) {
  if (selfPops > 0) {
    selfPops--
    e.stopImmediatePropagation()
    if (selfPops === 0) {
      for (const entry of waitingForPop.splice(0)) if (stack.includes(entry)) pushHistoryFor(entry)
    }
    return
  }
  if (ownedEntries === 0 && spareEntries === 0) return
  e.stopImmediatePropagation()
  // The user pressed back in the instant between a dialog closing and our own
  // step back: that press has already consumed the spare entry.
  if (spareEntries > 0) { spareEntries--; return }
  const top = stack[stack.length - 1]
  if (!top) { ownedEntries = 0; return }
  top.hasHistory = false
  ownedEntries = Math.max(0, ownedEntries - 1)
  if (top.onClose) top.onClose()
  // The dialog may stay open (unsaved-changes prompt declined, or only an
  // inner layer closed). Give it a fresh entry so the next back still works.
  setTimeout(() => { if (stack.includes(top)) pushHistoryFor(top) }, 80)
}

if (hasHistory) window.addEventListener('popstate', handlePopState)

function visibleFocusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter(
    (el) => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement
  )
}

function handleKeydown(e) {
  const top = stack[stack.length - 1]
  if (!top) return

  if (e.key === 'Escape') {
    // An open autocomplete dropdown gets Escape first: it closes the
    // suggestions, not the whole dialog behind it. (This listener runs in
    // capture phase, before the field's own handler, so check here.)
    const acWrap = e.target?.closest?.('.ac-wrap')
    if (acWrap && acWrap.querySelector('.ac-dropdown')) return
    e.preventDefault()
    e.stopPropagation()
    if (top.onClose) top.onClose()
    return
  }

  if (e.key !== 'Tab') return

  const root = top.getRoot()
  if (!root) return
  const nodes = visibleFocusables(root)
  if (nodes.length === 0) {
    e.preventDefault()
    return
  }
  const first = nodes[0]
  const last = nodes[nodes.length - 1]
  const active = document.activeElement
  if (e.shiftKey && (active === first || !root.contains(active))) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && (active === last || !root.contains(active))) {
    e.preventDefault()
    first.focus()
  }
}

/**
 * Imperatively register a dialog layer (for components that stay mounted
 * while the overlay is toggled, e.g. via v-model). Returns an unregister fn.
 */
export function pushDialog(getRoot, onClose) {
  const entry = { getRoot, onClose, hasHistory: false }
  stack.push(entry)
  pushHistoryFor(entry)
  if (!listenerAttached) {
    document.addEventListener('keydown', handleKeydown, true)
    listenerAttached = true
  }
  return () => {
    const idx = stack.indexOf(entry)
    if (idx >= 0) stack.splice(idx, 1)
    releaseHistoryFor(entry)
    if (stack.length === 0 && listenerAttached) {
      document.removeEventListener('keydown', handleKeydown, true)
      listenerAttached = false
    }
  }
}

/**
 * Dialog behavior for overlay components: Escape-to-close, focus trapping,
 * initial focus, and focus restoration on unmount.
 *
 * Usage:
 *   const dialogRef = ref(null)
 *   useDialog(dialogRef, { onClose: () => emit('close') })
 *   <div ref="dialogRef" role="dialog" aria-modal="true">…</div>
 *
 * `target` may also be a function returning the current overlay element, for
 * components whose topmost layer changes (teleported overlays, lightboxes).
 */
export function useDialog(target, { onClose, initialFocus } = {}) {
  let previouslyFocused = null
  let pop = null
  const getRoot = () => (typeof target === 'function' ? target() : target?.value)

  onMounted(async () => {
    previouslyFocused = document.activeElement
    const root = getRoot()
    pop = pushDialog(getRoot, onClose)
    if (!root) return
    await nextTick()
    const focusables = visibleFocusables(root)
    // Prefer an explicit autofocus target, then the first real control —
    // landing on the Close ✕ (the first focusable in most panels) puts
    // keyboard users one Tab from leaving the dialog's start.
    const firstControl = focusables.find(el =>
      !el.classList.contains('modal-close') && !el.classList.contains('panel-close') && !el.classList.contains('subs-close'))
    const focusTarget =
      (typeof initialFocus === 'function' ? initialFocus() : initialFocus) ||
      root.querySelector('[data-autofocus]') ||
      firstControl ||
      focusables[0]
    if (focusTarget) {
      focusTarget.focus()
    } else {
      root.setAttribute('tabindex', '-1')
      root.focus()
    }
  })

  onBeforeUnmount(() => {
    if (pop) pop()
    if (previouslyFocused && typeof previouslyFocused.focus === 'function' && previouslyFocused.isConnected) {
      previouslyFocused.focus()
    } else if (document.activeElement === document.body) {
      // The trigger was unmounted while the dialog was open (e.g. its card
      // was dismissed from inside): land on the page heading instead of body.
      const heading = document.querySelector('h1, h2')
      if (heading) {
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1')
        heading.focus({ preventScroll: true })
      }
    }
  })
}

export { visibleFocusables }

/**
 * Move focus into a dialog/step that just re-rendered (e.g. picking a
 * catalogue result unmounts the button that had focus). Prefers an explicit
 * [data-autofocus] target, then the first non-close control.
 */
export function focusFirstIn(root) {
  if (!root) return
  const target =
    root.querySelector('[data-autofocus]') ||
    visibleFocusables(root).find(el =>
      !el.classList.contains('modal-close') && !el.classList.contains('panel-close') && !el.classList.contains('subs-close'))
  target?.focus()
}
