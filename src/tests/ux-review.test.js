import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { defineComponent, h, ref, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { weekStreak, isoWeek } from '../lib/streak.js'
import { setPendingImport, takePendingImport } from '../lib/pendingImport.js'
import { readEmailPrefs } from '../lib/emailPrefs.js'
import { appLink, wantsEmail, EMAIL_PREFS_URL, withCampaign, localHour, inQuietHours, isLocalMorning, localDow } from '../../scripts/lib/email-prefs.js'
import en from '../locales/en.js'
import es from '../locales/es.js'

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')

describe('weekStreak', () => {
  const today = new Date('2026-11-27T12:00:00Z') // Friday, ISO week 48

  it('is zero with no logs or only old ones', () => {
    expect(weekStreak([], today).weeks).toBe(0)
    expect(weekStreak(['2026-10-01T12:00:00Z'], today).weeks).toBe(0)
  })

  it('counts consecutive weeks ending this week', () => {
    const s = weekStreak(['2026-11-25T20:00:00Z', '2026-11-18T20:00:00Z', '2026-11-11T20:00:00Z'], today)
    expect(s).toEqual({ weeks: 3, loggedThisWeek: true })
  })

  it('stays alive when the latest log was last week', () => {
    const s = weekStreak(['2026-11-20T20:00:00Z', '2026-11-12T20:00:00Z'], today)
    expect(s).toEqual({ weeks: 2, loggedThisWeek: false })
  })

  it('stops at the first missed week and ignores bad dates', () => {
    const s = weekStreak(['2026-11-25T20:00:00Z', 'not a date', null, '2026-11-04T20:00:00Z'], today)
    expect(s.weeks).toBe(1)
  })

  it('handles the year boundary', () => {
    expect(isoWeek(new Date('2027-01-01T12:00:00Z'))).toBe('2026-W53')
    const s = weekStreak(['2027-01-05T12:00:00Z', '2026-12-30T12:00:00Z'], new Date('2027-01-06T12:00:00Z'))
    expect(s.weeks).toBe(2)
  })
})

describe('pending share import', () => {
  beforeEach(() => localStorage.clear())

  it('round-trips a share and forgets it after one read', () => {
    setPendingImport('share', 'abc-123')
    expect(takePendingImport()).toBe('/share/abc-123')
    expect(takePendingImport()).toBeNull()
  })

  it('supports wishlists', () => {
    setPendingImport('wishlist', 'w1')
    expect(takePendingImport()).toBe('/wishlist/w1')
  })

  it('rejects anything that is not a plain id (no open redirects)', () => {
    setPendingImport('share', '../../evil')
    setPendingImport('share', 'a/b')
    setPendingImport('admin', 'abc')
    expect(takePendingImport()).toBeNull()
    localStorage.setItem('dj_pending_import', JSON.stringify({ kind: 'share', id: '//evil.example', at: Date.now() }))
    expect(takePendingImport()).toBeNull()
  })

  it('expires after a week', () => {
    setPendingImport('share', 'abc')
    expect(takePendingImport(Date.now() + 8 * 24 * 60 * 60 * 1000)).toBeNull()
  })
})

describe('e-mail preferences', () => {
  it('default to on, in the app and in the scripts', () => {
    expect(readEmailPrefs(null)).toEqual({ weekly: true, reminders: true, social: true, updates: true })
    expect(wantsEmail({ user_metadata: {} }, 'weekly')).toBe(true)
    expect(wantsEmail(undefined, 'social')).toBe(true)
  })

  it('respect an explicit opt-out', () => {
    const user = { user_metadata: { email_prefs: { weekly: false, activity: true } } }
    expect(readEmailPrefs(user)).toEqual({ weekly: false, reminders: true, social: true, updates: true })
    expect(wantsEmail(user, 'weekly')).toBe(false)
    expect(wantsEmail(user, 'reminders')).toBe(true)
  })

  it('a legacy activity opt-out still silences social and updates', () => {
    const user = { user_metadata: { email_prefs: { activity: false } } }
    expect(readEmailPrefs(user)).toMatchObject({ social: false, updates: false })
    expect(wantsEmail(user, 'social')).toBe(false)
    expect(wantsEmail(user, 'updates')).toBe(false)
    expect(wantsEmail(user, 'weekly')).toBe(true)
  })

  it('every e-mail script links to the preferences panel and honours opt-outs', () => {
    expect(EMAIL_PREFS_URL).toBe('https://dramjournal.online/app?open=email-settings')
    for (const f of ['scripts/process-notifications.js', 'scripts/send-reengagement-email.js', 'scripts/send-recommendations-email.js']) {
      expect(read(f), f).toContain('EMAIL_PREFS_URL')
    }
    for (const f of ['scripts/process-notifications.js', 'scripts/process-reengagement.js', 'scripts/generate-recommendations.js']) {
      expect(read(f), f).toContain('wantsEmail(')
    }
  })
})

describe('e-mail send-time helpers', () => {
  const noonUtc = new Date('2026-12-21T12:00:00Z') // Monday

  it('tags links for attribution without changing appLink', () => {
    expect(withCampaign(appLink('inbox'), 'weekly'))
      .toBe('https://dramjournal.online/app?open=inbox&utm_source=email&utm_campaign=weekly')
    expect(withCampaign('https://x.test/path', 'a b'))
      .toBe('https://x.test/path?utm_source=email&utm_campaign=a%20b')
    expect(withCampaign(appLink('inbox'), '')).toBe(appLink('inbox'))
  })

  it('computes local hour, quiet hours and the morning window', () => {
    expect(localHour('UTC', noonUtc)).toBe(12)
    expect(localHour('America/New_York', noonUtc)).toBe(7)
    expect(inQuietHours('America/New_York', 22, 6, noonUtc)).toBe(false)              // 07:00
    expect(inQuietHours('America/New_York', 22, 6, new Date('2026-12-21T04:00:00Z'))).toBe(true) // 23:00
    expect(isLocalMorning('America/New_York', 6, 12, noonUtc)).toBe(true)             // 07:00
    expect(isLocalMorning('Asia/Tokyo', 6, 12, noonUtc)).toBe(false)                  // 21:00
  })

  it('knows the local day of week', () => {
    expect(localDow('UTC', noonUtc)).toBe(1)
    expect(localDow('Pacific/Kiritimati', noonUtc)).toBe(2) // UTC+14 → Tuesday 02:00
  })
})

describe('e-mail deep links', () => {
  it('builds /app?open= links', () => {
    expect(appLink('inbox')).toBe('https://dramjournal.online/app?open=inbox')
    expect(appLink()).toBe('https://dramjournal.online/app')
  })

  it('only uses targets the app understands', () => {
    const app = read('src/views/AppView.vue')
    const block = app.slice(app.indexOf('const DEEP_LINKS = {'), app.indexOf('function applyDeepLink'))
    const known = [...block.matchAll(/^\s+'?([a-z-]+)'?:\s+\(\) =>/gm)].map(m => m[1])
    expect(known).toEqual(expect.arrayContaining(['inbox', 'stats', 'add', 'wishlist', 'feed', 'email-settings']))
    const scripts = ['scripts/process-notifications.js', 'scripts/send-reengagement-email.js', 'scripts/send-recommendations-email.js', 'scripts/lib/email-prefs.js']
    for (const f of scripts) {
      for (const m of read(f).matchAll(/appLink\('([^']+)'\)/g)) {
        expect(known, `${f} links to open=${m[1]}`).toContain(m[1])
      }
    }
  })

  it('no e-mail button points at the bare site root any more', () => {
    for (const f of ['scripts/process-notifications.js', 'scripts/send-reengagement-email.js', 'scripts/send-recommendations-email.js']) {
      const src = read(f)
      expect(src, f).not.toMatch(/<a href="https:\/\/dramjournal\.online"\s*\n\s*style="display:inline-block/)
      expect(src, f).not.toMatch(/<a href="\$\{APP_URL\}"\s*\n\s*style="display:inline-block/)
    }
  })

  it('the weekly e-mail no longer promises five whiskies', () => {
    const src = read('scripts/send-recommendations-email.js')
    expect(src).not.toMatch(/five whiskies|cinco whiskies/)
  })
})

describe('new copy exists in both languages', () => {
  const keys = [
    'passwordHint', 'accountCreatedFor', 'resendConfirmation', 'shareJoinTitle', 'shareJoinCta',
    'emptyJournalTitle', 'emptySearchCta', 'emptyScanCta', 'scanErrNetwork', 'csInJournal',
    'streakWeeks', 'emailPrefsTitle', 'replacePhoto',
  ]
  it.each(keys)('%s', (k) => {
    expect(en[k], `en.${k}`).toBeTruthy()
    expect(es[k], `es.${k}`).toBeTruthy()
  })

  it('password hint states the real minimum', async () => {
    const { MIN_PASSWORD_LENGTH } = await import('../lib/constants.js')
    expect(en.passwordHint(MIN_PASSWORD_LENGTH)).toContain(String(MIN_PASSWORD_LENGTH))
    expect(en.passwordTooShort).toContain(String(MIN_PASSWORD_LENGTH))
  })

  it('the landing page no longer promises a "finish" field the form does not have', () => {
    expect(JSON.stringify(en.landing.features)).not.toMatch(/palate, finish/)
    expect(JSON.stringify(es.landing.features)).not.toMatch(/paladar, final/)
  })
})

describe('back button closes the top dialog', () => {
  afterEach(() => { document.body.innerHTML = '' })

  function mountDialog(mod, onClose) {
    return mount(
      defineComponent({
        setup() {
          const rootEl = ref(null)
          mod.useDialog(rootEl, { onClose })
          return () => h('div', { ref: rootEl, role: 'dialog' }, [h('button', 'ok')])
        },
      }),
      { attachTo: document.body },
    )
  }

  it('gives an open dialog its own history entry and closes it on popstate', async () => {
    const mod = await import('../composables/useDialog.js')
    const pushSpy = vi.spyOn(window.history, 'pushState')
    const onClose = vi.fn()
    const wrapper = mountDialog(mod, onClose)
    await nextTick()

    expect(pushSpy).toHaveBeenCalledTimes(1)
    expect(pushSpy.mock.calls[0][0]).toMatchObject({ djDialog: true })

    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    expect(onClose).toHaveBeenCalledTimes(1)

    wrapper.unmount()
    pushSpy.mockRestore()
  })

  it('does not react to popstate when no dialog is open', async () => {
    const mod = await import('../composables/useDialog.js')
    const onClose = vi.fn()
    const wrapper = mountDialog(mod, onClose)
    await nextTick()
    wrapper.unmount()
    await new Promise(r => setTimeout(r, 20))
    onClose.mockClear()
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('source-level guards for the review fixes', () => {
  it('an unrated entry writes a null rating to dram_logs, never 0', () => {
    const src = read('src/composables/useWhiskies.js')
    expect(src).not.toMatch(/rating:\s+data\.rating \?\? null,\s+\/?\/?.*\n\s+notes:\s+data\.notes\s+\?\? null,\n\s+\}\)\n\s+if \(dramErr\)/)
    expect(src).toMatch(/rating:\s+data\.rating \|\| null/)
    expect(src).toMatch(/rating:\s+result\.rating \|\| null/)
  })

  it('share pages send logged-out visitors to sign-up, not the landing page', () => {
    for (const f of ['src/views/ShareView.vue', 'src/views/WishlistShareView.vue']) {
      const src = read(f)
      expect(src, f).toContain("query: { auth: 'register' }")
      expect(src, f).toContain('setPendingImport(')
      expect(src, f).toContain("path: '/app', query: { list: 'wishlist' }")
    }
  })

  it('the wishlist share modal is reachable from the app', () => {
    expect(read('src/views/AppView.vue')).toContain('<WishlistShareModal')
  })

  it('a failed save no longer shows the "could not load" banner', () => {
    const src = read('src/views/AppView.vue')
    expect(src).not.toContain(`syncStatus === 'error'`)
    expect(src).toContain('v-if="loadError"')
  })
})
