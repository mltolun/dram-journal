import { storage } from './storage.js'

// Guest-save for shared dram/wishlist pages: logged-out visitors can keep
// bottles on this device, then they are imported into the account at the
// next sign-in (AppView.initUserData). Dedupe happens at insert time via
// useWhiskies' already-exists check.
const KEY = 'dj_guest_wishlist'

export function guestItems() {
  try { return JSON.parse(storage.get(KEY) || '[]') } catch { return [] }
}

export function guestAdd(fields) {
  if (!fields?.name) return guestItems()
  const items = guestItems()
  const exists = items.some(i => i.name === fields.name && (i.distillery || '') === (fields.distillery || ''))
  if (!exists) items.push(fields)
  storage.set(KEY, JSON.stringify(items))
  return items
}

export function guestHas(name, distillery) {
  return guestItems().some(i => i.name === name && (i.distillery || '') === (distillery || ''))
}

export function guestClear() { storage.remove(KEY) }
