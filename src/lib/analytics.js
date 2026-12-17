import { storage } from './storage.js'

// Privacy-light product analytics.
// - No cookies, no fingerprinting, no third-party scripts.
// - Events are queued in localStorage; if VITE_ANALYTICS_ENDPOINT is set
//   they are also POSTed (beacon) to that collector. Without an endpoint
//   the queue stays on-device (useful for local funnel debugging) and
//   nothing leaves the browser.
// - Property values are deliberately coarse (counts, enum labels) — never
//   whisky names, emails, notes, or free text.
const QUEUE_KEY = 'dj_analytics_queue'
const ENDPOINT = import.meta.env?.VITE_ANALYTICS_ENDPOINT || ''

function readQueue() {
  try { return JSON.parse(storage.get(QUEUE_KEY) || '[]') } catch { return [] }
}

export function track(event, props = {}) {
  try {
    const entry = { event, props, ts: Date.now(), path: location.pathname }
    const queue = [...readQueue(), entry].slice(-200)
    storage.set(QUEUE_KEY, JSON.stringify(queue))
    if (ENDPOINT && typeof navigator !== 'undefined') {
      const body = JSON.stringify(entry)
      if (navigator.sendBeacon) navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))
      else fetch(ENDPOINT, { method: 'POST', body, keepalive: true }).catch(() => {})
    }
    return entry
  } catch { return null }
}

export function analyticsQueue() { return readQueue() }
