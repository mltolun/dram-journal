import { describe, it, expect, vi } from 'vitest'

vi.mock('../lib/supabase.js', () => ({ sb: { from: vi.fn(() => ({})), rpc: vi.fn() } }))

import { weekStreak } from '../lib/streak.js'
import { whiskies, dramLogs } from '../composables/useWhiskies.js'
import { pendingRequests } from '../composables/useSubscriptions.js'
import { computeNextBestAction } from '../composables/useNextBestAction.js'

const WEEK = 7 * 86400000
const today = new Date('2026-12-09T12:00:00Z')
const ago = (...weeks) => weeks.map(n => new Date(today.getTime() - n * WEEK).toISOString())

describe('streak freeze', () => {
  it('bridges one missed week after four logged weeks', () => {
    expect(weekStreak(ago(2, 3, 4, 5), today)).toEqual({ weeks: 4, loggedThisWeek: false, frozen: true })
    expect(weekStreak(ago(0, 2, 3, 4, 5), today)).toEqual({ weeks: 5, loggedThisWeek: true, frozen: true })
  })
  it('is not available before four weeks, or for two missed weeks', () => {
    expect(weekStreak(ago(2, 3, 4), today).weeks).toBe(0)
    expect(weekStreak(ago(3, 4, 5, 6), today).weeks).toBe(0)
  })
})

describe('next best action', () => {
  const run = (list, logs = [], requests = []) => {
    whiskies.value = list
    dramLogs.value = logs.map(tasted_at => ({ tasted_at }))
    pendingRequests.value = requests
    return computeNextBestAction(today)?.id ?? null
  }
  it('follows the priority order', () => {
    expect(run([], ago(1))).toBe('log')
    expect(run([{ id: 'a', list: 'journal' }])).toBe('rate')
    expect(run([{ id: 'b', list: 'wishlist' }])).toBe('journal')
    expect(run([], [], [{ follower_id: 'f' }])).toBe('follow')
    expect(run([{ id: 'a', list: 'journal', rating: 3 }])).toBeNull()
  })
})
