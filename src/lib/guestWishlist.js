import { storage } from './storage.js'

// Guest-save for shared dram/wishlist pages: logged-out visitors can keep
// bottles on this device, then they are imported into the account at the
// next sign-in (AppView.initUserData). Dedupe happens at insert time via
// useWhiskies' already-exists check.
const KEY = 'dj_guest_wishlist'
// A guest list older than a week is stale (and, on a shared device, no
// longer plausibly the current visitor's) — drop it on read.
const TTL_MS = 7 * 24 * 60 * 60 * 1000

function norm(v) { return String(v || '').toLowerCase().trim() }
function sameBottle(a, b) {
  return norm(a?.name) === norm(b?.name) && norm(a?.distillery) === norm(b?.distillery)
}

export function guestItems() {
  try {
    const raw = JSON.parse(storage.get(KEY) || '[]')
    if (!Array.isArray(raw)) return []
    const now = Date.now()
    return raw.filter(i => i && (!i._savedAt || now - i._savedAt <= TTL_MS))
  } catch { return [] }
}

/** Returns the stored items, or false when storage refused the write
 * (blocked/full) — callers must not claim "saved" in that case. */
export function guestAdd(fields) {
  if (!fields?.name) return guestItems()
  const items = guestItems()
  if (!items.some(i => sameBottle(i, fields))) {
    items.push({ ...fields, _savedAt: Date.now() })
  }
  if (!storage.set(KEY, JSON.stringify(items))) return false
  return items
}

/** Replace the stored list (used after a partial sign-in import so only the
 * failed items remain for a later retry). Returns false on storage failure. */
export function guestReplace(items) {
  if (!items.length) { guestClear(); return true }
  return storage.set(KEY, JSON.stringify(items))
}

export function guestHas(name, distillery) {
  return guestItems().some(i => sameBottle(i, { name, distillery }))
}

export function guestClear() { storage.remove(KEY) }
