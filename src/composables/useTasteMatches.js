import { ref, computed } from 'vue'
import { sb } from '../lib/supabase.js'
import { currentUser } from './useAuth.js'
import { isMissingRpc } from '../lib/rpc.js'
import { discoveryModeFromMetadata, displayNameFromEmail } from '../lib/tasteMatches.js'
import { track } from '../lib/analytics.js'

// Taste-twin discovery state. All RPCs are aggregates-only and opt-in on the
// server; a missing migration degrades to an empty, explainer-friendly state
// instead of breaking the panels that host this feature.

export const tasteMatches = ref([])
export const palateOpposites = ref([])
export const tasteMatchesLoading = ref(false)
export const tasteMatchesError = ref(false)
const detailCache = new Map()

export const discoveryMode = computed(() => discoveryModeFromMetadata(currentUser.value?.user_metadata))
export const myDisplayName = computed(() =>
  String(currentUser.value?.user_metadata?.display_name || '').trim()
  || displayNameFromEmail(currentUser.value?.email))

function isMissing(error) {
  return isMissingRpc(error) || /get_taste_matches|get_taste_palate|get_bottle_kindred|dismiss_taste_match/.test(error?.message || '')
}

export function useTasteMatches() {
  async function loadMatches() {
    if (!currentUser.value || discoveryMode.value === 'private') {
      tasteMatches.value = []
      palateOpposites.value = []
      return []
    }
    tasteMatchesLoading.value = true
    tasteMatchesError.value = false
    try {
      const [closeRes, oppositeRes] = await Promise.all([
        sb.rpc('get_taste_matches', { p_limit: 12, p_mode: 'close' }),
        sb.rpc('get_taste_matches', { p_limit: 3, p_mode: 'opposite' }),
      ])
      if (closeRes.error && !isMissing(closeRes.error)) throw closeRes.error
      if (oppositeRes.error && !isMissing(oppositeRes.error)) console.warn('opposites load failed:', oppositeRes.error.message)
      tasteMatches.value = Array.isArray(closeRes.data) ? closeRes.data : []
      palateOpposites.value = Array.isArray(oppositeRes.data) ? oppositeRes.data : []
      return tasteMatches.value
    } catch (e) {
      console.warn('loadMatches failed:', e?.message)
      tasteMatchesError.value = true
      return []
    } finally {
      tasteMatchesLoading.value = false
    }
  }

  async function loadPalate(candidateId) {
    if (!candidateId) return null
    if (detailCache.has(candidateId)) return detailCache.get(candidateId)
    try {
      const { data, error } = await sb.rpc('get_taste_palate', { p_candidate_id: candidateId })
      if (error) {
        if (!isMissing(error)) console.warn('loadPalate failed:', error.message)
        return null
      }
      if (data) detailCache.set(candidateId, data)
      return data || null
    } catch (e) {
      console.warn('loadPalate failed:', e?.message)
      return null
    }
  }

  // Seed the preview cache from a list payload (same shape, less detail).
  function seedPalate(match) {
    if (match?.user_id) detailCache.set(match.user_id, match)
  }

  async function loadBottleKindred({ catalogueId = null, name = null, distillery = null, list = 'journal' } = {}) {
    if (!currentUser.value || discoveryMode.value === 'private') return []
    if (!catalogueId && !name) return []
    try {
      const { data, error } = await sb.rpc('get_bottle_kindred', {
        p_catalogue_id: catalogueId,
        p_name: name,
        p_distillery: distillery || '',
        p_list: list,
        p_limit: 5,
      })
      if (error) {
        if (!isMissing(error)) console.warn('loadBottleKindred failed:', error.message)
        return []
      }
      const rows = Array.isArray(data) ? data : []
      rows.forEach(seedPalate)
      return rows
    } catch (e) {
      console.warn('loadBottleKindred failed:', e?.message)
      return []
    }
  }

  async function dismissMatch(candidateId) {
    tasteMatches.value = tasteMatches.value.filter(m => m.user_id !== candidateId)
    palateOpposites.value = palateOpposites.value.filter(m => m.user_id !== candidateId)
    detailCache.delete(candidateId)
    track('taste_match_dismissed', {})
    try {
      const { error } = await sb.rpc('dismiss_taste_match', { p_candidate_id: candidateId })
      if (error && !isMissing(error)) console.warn('dismiss failed:', error.message)
    } catch (e) { console.warn('dismiss failed:', e?.message) }
  }

  async function saveDiscovery({ displayName, mode }) {
    const data = {
      taste_discovery: mode,
      // Keep the original boolean in sync so older profile links keep working.
      public_profile: mode === 'public',
    }
    const cleanName = String(displayName || '').trim().slice(0, 40)
    if (cleanName) data.display_name = cleanName
    const { error } = await sb.auth.updateUser({ data })
    if (error) throw error
    if (currentUser.value) {
      currentUser.value = {
        ...currentUser.value,
        user_metadata: { ...(currentUser.value.user_metadata || {}), ...data },
      }
    }
    track('taste_discovery_changed', { mode })
    return data
  }

  return {
    tasteMatches, palateOpposites, tasteMatchesLoading, tasteMatchesError,
    discoveryMode, myDisplayName,
    loadMatches, loadPalate, loadBottleKindred, dismissMatch, saveDiscovery, seedPalate,
  }
}

export function clearPalateCache() {
  detailCache.clear()
}
