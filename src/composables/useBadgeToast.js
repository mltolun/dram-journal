import { ref } from 'vue'

export const badgeToastData    = ref(null)   // { id, icon, name, desc }
export const badgeToastVisible = ref(false)

// Queue so rapid consecutive unlocks each get shown instead of replacing one another.
const queue = []
let badgeTimer = null
let gapTimer = null
let showing = false
let paused = false

function clearTimers() {
  clearTimeout(badgeTimer)
  clearTimeout(gapTimer)
  badgeTimer = null
  gapTimer = null
}

function armTimer() {
  clearTimers()
  badgeTimer = setTimeout(() => hideCurrent(), 8000)
}

function advance() {
  // brief gap before the next celebration
  gapTimer = setTimeout(showNext, 350)
}

function showNext() {
  const next = queue.shift()
  if (!next) {
    showing = false
    badgeToastData.value = null
    return
  }
  showing = true
  badgeToastData.value    = next
  badgeToastVisible.value = true
  if (!paused) armTimer()
}

function hideCurrent() {
  clearTimers()
  badgeToastVisible.value = false
  advance()
}

export function useBadgeToast() {
  function badgeToast(icon, name, desc, id) {
    queue.push({ id, icon, name, desc })
    if (!showing) showNext()
  }
  /** Dismiss the visible badge now (clearing its timer) and move the queue on. */
  function dismissBadgeToast() {
    if (!badgeToastVisible.value) return
    hideCurrent()
  }
  /** Hover/focus on the toast (e.g. its CTA is focused) pauses auto-hide. */
  function pauseBadgeToast() {
    paused = true
    clearTimers()
  }
  function resumeBadgeToast() {
    paused = false
    if (badgeToastVisible.value) armTimer()
    else if (showing) showNext()
  }
  return { badgeToast, badgeToastData, badgeToastVisible, dismissBadgeToast, pauseBadgeToast, resumeBadgeToast }
}
