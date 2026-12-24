import { storage } from './storage.js'

// A logged-out visitor on a share page who chooses to sign up / sign in wants
// to come back to that share afterwards. Remember it across the auth round trip
// (including the e-mail confirmation link, which reopens the app from scratch).

const KEY = 'dj_pending_import'
const TTL_MS = 7 * 24 * 60 * 60 * 1000
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/

export function setPendingImport(kind, id) {
  if (!['share', 'wishlist'].includes(kind) || !ID_RE.test(String(id))) return false
  return storage.set(KEY, JSON.stringify({ kind, id: String(id), at: Date.now() }))
}

export function clearPendingImport() {
  storage.remove(KEY)
}

/** Returns the path of the remembered share (and forgets it), or null. */
export function takePendingImport(now = Date.now()) {
  const raw = storage.get(KEY)
  if (!raw) return null
  storage.remove(KEY)
  try {
    const { kind, id, at } = JSON.parse(raw)
    if (!['share', 'wishlist'].includes(kind) || !ID_RE.test(String(id))) return null
    if (!at || now - at > TTL_MS) return null
    return `/${kind}/${id}`
  } catch {
    return null
  }
}
