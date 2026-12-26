// Next-best-action selection (M2): exactly one action is derived from the
// current state, in priority order:
//   1. streak due          -> log a dram
//   2. unrated journal entry -> rate it
//   3. wishlist item not in the journal -> open it
//   4. pending follow request -> accept it

import { computed } from 'vue'
import { weekStreak } from '../lib/streak.js'
import { journal, wishlist, dramLogs } from './useWhiskies.js'
import { pendingRequests, myFollowers } from './useSubscriptions.js'
import { currentUser } from './useAuth.js'
import { discoveryModeFromMetadata } from '../lib/tasteMatches.js'
import { storage } from '../lib/storage.js'

export function computeNextBestAction(today = new Date()) {
  const streak = weekStreak(dramLogs.value.map(l => l.tasted_at || l.created_at), today)
  if (streak.weeks >= 1 && !streak.loggedThisWeek) return { id: 'log' }
  // A journal entry with no rating (0/null/undefined) still needs a rating.
  const unrated = journal.value.find(w => !w.rating)
  if (unrated) return { id: 'rate', whisky: unrated }
  // A wishlist item that is not in the journal yet.
  const journalIds = new Set(journal.value.map(w => w.id))
  const wish = wishlist.value.find(w => !journalIds.has(w.id))
  if (wish) return { id: 'journal', whisky: wish }
  if (pendingRequests.value.length > 0) return { id: 'follow' }
  // Someone follows them but the shelf is hidden: suggest publishing, once ever.
  const meta = currentUser.value?.user_metadata
  if (currentUser.value && myFollowers.value.length > 0
    && discoveryModeFromMetadata(meta) !== 'public'
    && !storage.get('dj_publish_prompted')) return { id: 'publish' }
  return null
}

export function useNextBestAction() {
  return { action: computed(computeNextBestAction) }
}
