import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import en from '../locales/en.js'
import es from '../locales/es.js'
import { parseWhiskyCSV } from '../utils/csv.js'
import { guestAdd, guestItems, guestHas, guestReplace, guestClear } from '../lib/guestWishlist.js'
import { setPendingImport, takePendingImport } from '../lib/pendingImport.js'
import { storage } from '../lib/storage.js'
import { withTimeout, isTimeoutError } from '../lib/withTimeout.js'
import { joinNames, displayLabel, displayNameFromEmail } from '../lib/tasteMatches.js'

const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8')

describe('locale catalogue parity', () => {
  it('en and es define the same top-level keys', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort())
  })

  it('the flavour-profile keys used by the UI exist in English', () => {
    expect(en.flavourProfile).toBeTruthy()
    expect(en.flavourProfileView).toBeTruthy()
    expect(en.flavourProfileSection).toBeTruthy()
    expect(en.flavorProfile).toBeUndefined()
  })

  it('no top-level value is undefined in either catalogue', () => {
    for (const [name, cat] of [['en', en], ['es', es]]) {
      for (const [k, v] of Object.entries(cat)) expect(v, `${name}.${k}`).not.toBeUndefined()
    }
  })
})

describe('CSV round-trip', () => {
  it('preserves rating, ABV, photo, catalogue id and trash', () => {
    const csv = [
      'List,Name,Distillery,Region / Origin,Style,Age / Maturation,Price,Date,Nose,Palate,Notes,Sweetness,Smokiness,Body,Fruitiness,Spiciness,Rating,ABV,PhotoURL,CatalogueId',
      'journal,Ardbeg 10,Ardbeg,Scotland,scotch,10 years,£45,2026-01-02,Peat,Smoke,Lovely,2,5,4,2,3,5,46%,https://img.example/a.jpg,4f5e5148-b0e2-4d2b-ba81-f29c591b7f9b',
      'trash,Old Bottle,Test,Scotland,scotch,,,2025-01-01,,,,,,,,,,,,',
      'wishlist,Bad Id,Brand,Scotland,scotch,,,,,,,,,,,,,not-a-uuid',
    ].join('\n')
    const rows = parseWhiskyCSV(csv)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({
      list: 'journal', name: 'Ardbeg 10', rating: 5, abv: '46%',
      photo_url: 'https://img.example/a.jpg',
      catalogue_id: '4f5e5148-b0e2-4d2b-ba81-f29c591b7f9b',
    })
    expect(rows[1].list).toBe('trash')
    expect(rows[2].list).toBe('wishlist')
    expect(rows[2].catalogue_id).toBeUndefined()
  })
})

describe('guest wishlist storage', () => {
  beforeEach(() => { localStorage.clear() })
  afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })

  it('reports failure when storage refuses the write', () => {
    vi.spyOn(storage, 'set').mockReturnValue(false)
    const res = guestAdd({ name: 'Ardbeg 10', distillery: 'Ardbeg' })
    expect(res).toBe(false)
    expect(guestHas('Ardbeg 10', 'Ardbeg')).toBe(false)
  })

  it('dedupes case-insensitively', () => {
    expect(Array.isArray(guestAdd({ name: 'Ardbeg 10', distillery: 'Ardbeg' }))).toBe(true)
    guestAdd({ name: '  ardbeg 10 ', distillery: 'ARDBEG' })
    expect(guestItems()).toHaveLength(1)
  })

  it('expires items older than a week', () => {
    const old = Date.now() - 8 * 24 * 60 * 60 * 1000
    localStorage.setItem('dj_guest_wishlist', JSON.stringify([{ name: 'Old', distillery: 'X', _savedAt: old }]))
    expect(guestItems()).toHaveLength(0)
  })

  it('guestReplace keeps only failed items', () => {
    guestAdd({ name: 'Keep', distillery: 'A' })
    guestReplace([{ name: 'Keep', distillery: 'A' }])
    expect(guestItems()).toHaveLength(1)
    guestReplace([])
    expect(guestItems()).toHaveLength(0)
    guestClear()
  })

  it('pending import reports failure when storage is blocked', () => {
    vi.spyOn(storage, 'set').mockReturnValue(false)
    expect(setPendingImport('share', 'abc')).toBe(false)
    expect(takePendingImport()).toBeNull()
  })
})

describe('withTimeout', () => {
  it('resolves fast promises', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 100)).resolves.toBe('ok')
  })

  it('rejects slow promises with a timeout error', async () => {
    vi.useFakeTimers()
    const p = withTimeout(new Promise(() => {}), 50)
    vi.advanceTimersByTime(60)
    await expect(p).rejects.toMatchObject({ code: 'timeout' })
    const err = await p.catch(e => e)
    expect(isTimeoutError(err)).toBe(true)
    vi.useRealTimers()
  })
})

describe('taste match labels', () => {
  it('joinNames honours the locale conjunction', () => {
    expect(joinNames(['a', 'b'], 'y')).toBe('a y b')
    expect(joinNames(['a', 'b', 'c'], 'y')).toBe('a, b y c')
  })

  it('display helpers accept a localized fallback', () => {
    expect(displayLabel(null, 'Amigo dram')).toBe('Amigo dram')
    expect(displayNameFromEmail('', 'Amigo dram')).toBe('Amigo dram')
  })
})

describe('toasts', () => {
  beforeEach(() => { vi.resetModules(); vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('plain toast stays 4s', async () => {
    const { useToast } = await import('../composables/useToast.js')
    const { toast, toastVisible } = useToast()
    toast('Hello')
    vi.advanceTimersByTime(3999)
    expect(toastVisible.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(toastVisible.value).toBe(false)
  })

  it('action toast pauses while hovered/focused and resumes afterwards', async () => {
    const { useToast } = await import('../composables/useToast.js')
    const { toastAction, actionToasts, pauseActionToast, resumeActionToast } = useToast()
    const handle = toastAction('Moved to trash', { actionLabel: 'Undo', duration: 1000 })
    vi.advanceTimersByTime(500)
    pauseActionToast(handle.id)
    vi.advanceTimersByTime(5000)
    expect(actionToasts.value).toHaveLength(1)
    resumeActionToast(handle.id, 1000)
    vi.advanceTimersByTime(1000)
    expect(actionToasts.value).toHaveLength(0)
  })
})

describe('badge toast queue', () => {
  beforeEach(() => { vi.resetModules(); vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('dismissing the visible badge advances the queue immediately', async () => {
    const { useBadgeToast } = await import('../composables/useBadgeToast.js')
    const { badgeToast, badgeToastData, badgeToastVisible, dismissBadgeToast } = useBadgeToast()
    badgeToast('GlassWater', 'First', 'One')
    badgeToast('Trophy', 'Second', 'Two')
    expect(badgeToastData.value.name).toBe('First')
    dismissBadgeToast()
    expect(badgeToastVisible.value).toBe(false)
    vi.advanceTimersByTime(350)
    expect(badgeToastVisible.value).toBe(true)
    expect(badgeToastData.value.name).toBe('Second')
  })

  it('pause holds auto-hide while the CTA is focused', async () => {
    const { useBadgeToast } = await import('../composables/useBadgeToast.js')
    const { badgeToast, badgeToastVisible, pauseBadgeToast } = useBadgeToast()
    badgeToast('GlassWater', 'First', 'One')
    pauseBadgeToast()
    vi.advanceTimersByTime(20000)
    expect(badgeToastVisible.value).toBe(true)
  })
})

describe('source-level regression guards for UX fixes', () => {
  it('useAuth declares resendConfirmation once, with the /app redirect', () => {
    const src = read('src/composables/useAuth.js')
    expect(src.match(/function resendConfirmation/g)).toHaveLength(1)
    expect(src).toMatch(/resendConfirmation[\s\S]*emailRedirectTo: appUrl\('app'\)/)
  })

  it('inbox items no longer wrap reply controls in a role=button keydown.space handler', () => {
    const src = read('src/components/InboxPanel.vue')
    expect(src).not.toContain('@keydown.space.prevent="expand(msg)"')
    expect(src).not.toContain('@keydown.space.prevent="expandSent(msg)"')
    expect(src).toMatch(/class="inbox-whisky-name inbox-item-toggle"/)
  })

  it('PostSaveSharePrompt persists the preference from every close path', () => {
    const src = read('src/components/PostSaveSharePrompt.vue')
    expect(src).toMatch(/function close\(\) \{\s*persistPref\(\)/)
    expect(src).toContain('useDialog(rootEl, { onClose: close })')
    expect(src).not.toContain('@click.self="$emit(\'close\')"')
  })

  it('ProfileView restores the session and reports load errors separately', () => {
    const src = read('src/views/ProfileView.vue')
    expect(src).toContain('await getSession()')
    expect(src).toContain('v-else-if="loadError"')
    expect(src).toContain("pending_incoming")
  })

  it('App.vue restores persisted sessions on cold load', () => {
    expect(read('src/App.vue')).toContain("'INITIAL_SESSION'")
  })

  it('delete-my-data checks every delete result before claiming success', () => {
    const src = read('src/components/AppHeader.vue')
    expect(src).not.toContain('catch {}')
    expect(src).toMatch(/if \(failures > 0\)/)
    expect(src).toContain('t.value.dataDeletePartial')
  })

  it('recommendation impressions are keyed to a valid uuid and report errors', () => {
    const src = read('src/components/RecommendationsPanel.vue')
    expect(src).toContain('UUID_RE')
    expect(src).toContain('rec_impressions insert failed')
    expect(src).toContain('recKey(rec)')
  })

  it('rec_impressions migration changes catalogue_id to uuid', () => {
    const sql = read('supabase/migrations/20261224_rec_impressions_uuid.sql')
    expect(sql).toMatch(/add column catalogue_id uuid/i)
  })

  it('scan and camera flows guard async races', () => {
    const scan = read('src/components/ScanModal.vue')
    expect(scan).toContain('loadToken')
    expect(scan).toContain('catalogue.clear()')
    expect(scan).toContain('function requestClose()')
    const cam = read('src/components/CameraCaptureModal.vue')
    expect(cam).toContain('generation')
    expect(cam).toContain('loadedmetadata')
  })

  it('CSV export includes the fields the import round-trips', () => {
    const src = read('src/utils/csv.js')
    expect(src).toContain("'Rating','ABV','PhotoURL','CatalogueId'")
  })

  it('share views never block the public RPC on session restore', () => {
    for (const f of ['src/views/ShareView.vue', 'src/views/WishlistShareView.vue']) {
      const src = read(f)
      expect(src, f).toContain('withTimeout(sb.rpc(')
      expect(src, f).not.toMatch(/onMounted\(async \(\) => \{\s*detectLocale\(\)[^}]*await getSession\(\)[\s\S]{0,120}await load\(\)/)
    }
  })

  it('region autocomplete uses the region column', () => {
    expect(read('src/components/Autocomplete.vue')).toMatch(/region:\s*'region'/)
    expect(read('src/components/WhiskyModal.vue')).toContain('category="region"')
  })
})
