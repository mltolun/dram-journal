#!/usr/bin/env node
/**
 * Full-site browser review for The Dram Journal.
 *
 * Run after `npm run build`:
 *   npm run review:ui
 *
 * Starts `vite preview` on 127.0.0.1:4173 when REVIEW_BASE_URL is not set,
 * signs in with the demo account, visits every route / major UI state in
 * desktop + mobile Chromium, records console/page/network errors, layout and
 * accessibility warnings, and writes screenshots + a Markdown report to
 * `.artifacts/website-review/<timestamp>/`.
 *
 * Env overrides:
 *   REVIEW_BASE_URL   existing server URL (skips spawning preview)
 *   REVIEW_EMAIL      review account (default demo@dramjournal.online)
 *   REVIEW_PASSWORD   review password (default DemoUser1234!)
 *   REVIEW_ONLY       substring filter for scenario names
 *   REVIEW_HEADED     "1" to watch the browser
 *   REVIEW_SHARE_ID, REVIEW_WISHLIST_SHARE_ID, REVIEW_PROFILE_ID
 *                      optional real IDs for public share/profile pages
 */

import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createServer } from 'node:net'
import 'dotenv/config'

let BASE = (process.env.REVIEW_BASE_URL || '').replace(/\/$/, '')
const EMAIL = process.env.REVIEW_EMAIL || process.env.DEMO_EMAIL || 'demo@dramjournal.online'
const PASSWORD = process.env.REVIEW_PASSWORD || process.env.DEMO_PASSWORD || 'DemoUser1234!'
const ONLY = (process.env.REVIEW_ONLY || '').trim().toLowerCase()
const HEADED = process.env.REVIEW_HEADED === '1'
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const OUT_DIR = resolve(`.artifacts/website-review/${STAMP}`)
const SHOT_DIR = resolve(OUT_DIR, 'screenshots')
mkdirSync(SHOT_DIR, { recursive: true })

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
}

let previewProc = null
let serverStarted = false

async function serverUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) })
    return res.ok || res.status < 500
  } catch {
    return false
  }
}

async function isOurApp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) })
    if (!res.ok) return false
    const html = await res.text()
    return html.includes('The Dram Journal')
  } catch {
    return false
  }
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createServer()
    srv.once('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolvePort(port))
    })
  })
}

async function ensureServer() {
  if (BASE) {
    if (await serverUp(BASE)) return
    throw new Error(`REVIEW_BASE_URL ${BASE} is not reachable`)
  }
  // Reuse an existing Dram Journal preview on the default port, but never a
  // different app that happens to be listening there.
  if (await isOurApp('http://127.0.0.1:4173')) {
    BASE = 'http://127.0.0.1:4173'
    return
  }
  if (!existsSync(resolve('dist/index.html'))) {
    throw new Error('dist/index.html is missing — run `npm run build` first')
  }
  const port = await freePort()
  BASE = `http://127.0.0.1:${port}`
  previewProc = spawn(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )
  previewProc.stderr.on('data', () => {})
  for (let i = 0; i < 80; i++) {
    if (await serverUp(BASE)) { serverStarted = true; return }
    await new Promise(r => setTimeout(r, 250))
  }
  throw new Error(`Preview server did not start at ${BASE}`)
}

function stopServer() {
  if (previewProc && !previewProc.killed) {
    previewProc.kill('SIGTERM')
    previewProc = null
  }
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70)
}

const state = { consoleErrors: [], pageErrors: [], badResponses: [], steps: [] }
let scenariosRun = 0

function currentIssueBucket() {
  return {
    consoleErrors: state.consoleErrors,
    pageErrors: state.pageErrors,
    badResponses: state.badResponses,
    steps: state.steps,
  }
}

function resetIssues() {
  state.consoleErrors = []
  state.pageErrors = []
  state.badResponses = []
  state.steps = []
}

function attachListeners(page) {
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return
    const text = msg.text().replace(/\s+/g, ' ').trim()
    // Browsers log failed resources twice (console + response) — keep both short.
    state.consoleErrors.push(text.slice(0, 400))
  })
  page.on('pageerror', (err) => {
    state.pageErrors.push(String(err?.stack || err?.message || err).slice(0, 700))
  })
  page.on('response', (res) => {
    const status = res.status()
    if (status < 400) return
    const url = res.url()
    if (/favicon\.ico/i.test(url)) return
    state.badResponses.push(`${status} ${res.request().method()} ${url.replace(BASE, '')}`.slice(0, 400))
  })
}

async function settle(page, ms = 700) {
  await page.waitForLoadState('domcontentloaded', { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(ms)
}

async function visible(page, selector, timeout = 12000) {
  await page.locator(selector).first().waitFor({ state: 'visible', timeout })
}

async function waitAppReady(page) {
  // Wait past the initial Supabase load so audits/screenshots see real data,
  // not the skeleton grid or the loading dot.
  await page.waitForFunction(() => {
    const dot = document.querySelector('.avatar-sync-dot')
    if (!dot) return false
    const loading = document.querySelector('.skeleton-grid, .stats-syncing, .feed-loading')
    return dot.classList.contains('sync-ok') && !loading
  }, null, { timeout: 20000 }).catch(() => {})
  await page.waitForTimeout(200)
}

async function auditPage(page) {
  return await page.evaluate(() => {
    const isVisible = (el) => {
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) !== 0 && r.width > 0 && r.height > 0
    }
    const desc = (el) => {
      const tag = el.tagName.toLowerCase()
      const id = el.id ? `#${el.id}` : ''
      const cls = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
        : ''
      const text = (el.getAttribute('aria-label') || el.innerText || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 28)
      return `${tag}${id}${cls}${text ? `(“${text}”)` : ''}`
    }
    const nameFor = (el) => {
      const aria = (el.getAttribute('aria-label') || '').trim()
      if (aria) return aria
      const labelledBy = el.getAttribute('aria-labelledby')
      if (labelledBy) {
        const t = labelledBy.split(/\s+/).map(id => document.getElementById(id)?.innerText || document.getElementById(id)?.textContent || '').join(' ').trim()
        if (t) return t
      }
      const title = (el.getAttribute('title') || '').trim()
      if (title) return title
      if (el.id) {
        const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`)
        if (label?.innerText.trim()) return label.innerText.trim()
      }
      const wrapping = el.closest('label')
      if (wrapping?.innerText.trim()) return wrapping.innerText.trim()
      if (el.tagName === 'INPUT' && ['submit', 'button'].includes(el.type) && el.value) return el.value
      const text = (el.innerText || el.textContent || '').trim()
      if (text) return text
      const imgAlt = el.querySelector?.('img[alt]')?.getAttribute('alt')?.trim()
      if (imgAlt) return imgAlt
      const placeholder = (el.getAttribute('placeholder') || '').trim()
      if (placeholder) return placeholder
      return ''
    }

    const unnamed = []
    const smallTargets = []
    const controls = [...document.querySelectorAll('button, a[href], input, select, textarea')]
    for (const el of controls) {
      if (!isVisible(el)) continue
      if (el.disabled) continue
      if (!nameFor(el)) unnamed.push(desc(el))
      if (window.innerWidth <= 768 && (el.tagName === 'BUTTON' || el.tagName === 'A')) {
        const r = el.getBoundingClientRect()
        if ((r.width < 24 || r.height < 24) && !el.closest('.toast')) smallTargets.push(`${desc(el)} ${Math.round(r.width)}×${Math.round(r.height)}`)
      }
    }

    const nav = document.querySelector('.app-sidebar')
    let bottomNav = null
    if (nav && isVisible(nav) && window.innerWidth <= 768) {
      const r = nav.getBoundingClientRect()
      bottomNav = {
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        height: Math.round(r.height),
        inViewport: r.left >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 2 && r.top >= 0,
      }
    }

    const scrollWidth = document.documentElement.scrollWidth
    const bodyText = (document.body.innerText || '').replace(/\s+/g, ' ').trim()
    return {
      title: document.title,
      url: location.pathname + location.search,
      bodyLength: bodyText.length,
      horizontalOverflow: Math.max(0, scrollWidth - window.innerWidth),
      unnamed: [...new Set(unnamed)].slice(0, 12),
      unnamedCount: new Set(unnamed).size,
      smallTargets: [...new Set(smallTargets)].slice(0, 12),
      smallTargetCount: new Set(smallTargets).size,
      bottomNav,
    }
  })
}

async function loginAndSaveState(browser) {
  const context = await browser.newContext({ viewport: VIEWPORTS.desktop })
  const page = await context.newPage()
  resetIssues()
  attachListeners(page)
  const errors = []
  try {
    await page.goto(`${BASE}/app?auth=login`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await visible(page, '#auth-email', 15000)
    await page.fill('#auth-email', EMAIL)
    await page.fill('#auth-password', PASSWORD)
    await page.click('.btn-auth')
    await visible(page, '.app-layout', 20000)
    await settle(page, 1000)
    const storageState = await context.storageState()
    return { ok: true, storageState, errors, issues: currentIssueBucket() }
  } catch (e) {
    const authMsg = await page.locator('.auth-msg').first().innerText().catch(() => '')
    errors.push(`login failed: ${e?.message?.split('\n')[0]}${authMsg ? ` — ${authMsg}` : ''}`)
    return { ok: false, storageState: null, errors, issues: currentIssueBucket() }
  } finally {
    await context.close()
  }
}

function makeScenarios() {
  const publicRoutes = [
    { name: 'landing', path: '/', selector: '.landing' },
    { name: 'privacy', path: '/privacy', selector: '.legal' },
    { name: 'terms', path: '/terms', selector: '.legal' },
    { name: 'help', path: '/help', selector: '.legal' },
    { name: 'sample-journal', path: '/sample', selector: '.sample' },
    { name: 'reset-password', path: '/reset', selector: '.auth-box' },
    { name: 'shared-dram', path: `/share/${process.env.REVIEW_SHARE_ID || '__missing_share__'}`, selector: 'main, .share-error' },
    { name: 'shared-wishlist', path: `/wishlist/${process.env.REVIEW_WISHLIST_SHARE_ID || '__missing_wishlist__'}`, selector: 'main, .share-error' },
    { name: 'public-profile', path: `/u/${process.env.REVIEW_PROFILE_ID || '00000000-0000-0000-0000-000000000000'}`, selector: '.profile' },
    { name: 'not-found', path: '/this-page-does-not-exist', selector: '.nf' },
  ]

  const authScenarios = [
    {
      name: 'journal-gallery',
      path: '/app?view=gallery',
      selector: '.app-layout',
      async run(page, expect) {
        await expect('.whisky-grid')
        await expect('.view-toggle-btn')
      },
    },
    {
      name: 'journal-list',
      path: '/app?view=list',
      selector: '.app-layout',
      async run(page, expect) {
        await expect('.whisky-grid.list-view, .empty-grid, .empty-start')
      },
    },
    {
      name: 'journal-timeline',
      path: '/app?view=timeline',
      selector: '.app-layout',
      async run(page, expect) {
        await expect('.tl-view')
        await expect('.tl-header')
        const empty = await page.locator('.tl-empty').count()
        const bottles = await page.locator('.tl-bottle').count()
        if (!empty && !bottles) throw new Error('timeline rendered neither entries nor the empty state')
        // Switch range to 12 months to exercise the control and data path.
        const ranges = page.locator('.tl-range-btn')
        if (await ranges.count() >= 2) {
          await ranges.nth(1).click()
          await settle(page, 400)
          const empty2 = await page.locator('.tl-empty').count()
          const bottles2 = await page.locator('.tl-bottle').count()
          if (!empty2 && !bottles2) throw new Error('timeline 12-month range rendered neither entries nor the empty state')
        }
      },
    },
    {
      name: 'journal-filters',
      path: '/app?view=gallery',
      selector: '.app-layout',
      async run(page, expect) {
        await page.locator('.btn-filter').click()
        await expect('.filter-bar')
        const selects = page.locator('.filter-bar select')
        if (await selects.count() < 4) throw new Error('filter bar is missing filter selects')
        await page.locator('.btn-filter').click()
        await page.waitForTimeout(200)
      },
    },
    {
      name: 'wishlist',
      path: '/app?tab=wishlist',
      selector: '.app-layout',
      async run(page, expect) {
        await expect('.wishlist-layout')
      },
    },
    {
      name: 'feed',
      path: '/app?tab=feed',
      selector: '.app-layout',
      async run(page, expect) {
        await expect('.feed-panel')
        const loading = page.locator('.feed-loading')
        if (await loading.count()) await loading.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
        await settle(page, 500)
        const state = await page.locator('.feed-item, .feed-editorial, .feed-empty').count()
        if (!state) throw new Error('feed neither loaded items nor showed an empty/error state')
        if (await page.locator('.feed-empty[role="alert"]').count()) throw new Error('feed showed a load-failed alert')
      },
    },
    {
      name: 'dram-stats',
      path: '/app',
      selector: '.app-layout',
      async run(page, expect) {
        await page.locator('.sidebar-nav-item').nth(3).click()
        await expect('.stats-overlay')
        await expect('.stats-panel .badge-card')
        await page.locator('.stats-close').click()
        await page.locator('.stats-overlay').waitFor({ state: 'detached', timeout: 5000 })
        // Leave it open for the evidence screenshot.
        await page.locator('.sidebar-nav-item').nth(3).click()
        await expect('.stats-panel .badge-card')
      },
    },
    {
      name: 'header-menu',
      path: '/app',
      selector: '.app-layout',
      async run(page, expect) {
        await page.locator('.user-avatar').click()
        await expect('.avatar-menu')
        await page.keyboard.press('Escape')
        await page.locator('.avatar-menu').waitFor({ state: 'detached', timeout: 5000 })
        await page.locator('.user-avatar').click()
        await expect('.avatar-menu')
      },
    },
    {
      name: 'mobile-more-menu',
      path: '/app',
      selector: '.app-layout',
      mobileOnly: true,
      async run(page, expect) {
        const more = page.locator('.sidebar-nav-item--more')
        await more.click()
        await expect('.mobile-more-popover')
        await page.keyboard.press('Escape')
        await page.locator('.mobile-more-popover').waitFor({ state: 'detached', timeout: 5000 })
        await more.click()
        await expect('.mobile-more-popover')
      },
    },
  ]

  const scenarios = []
  for (const vp of Object.keys(VIEWPORTS)) {
    for (const r of publicRoutes) {
      scenarios.push({ ...r, viewport: vp, auth: false })
    }
    for (const s of authScenarios) {
      if (s.mobileOnly && vp !== 'mobile') continue
      scenarios.push({ ...s, viewport: vp, auth: true })
    }
  }
  return scenarios
}

async function runScenario(browser, scenario, storageState) {
  const context = await browser.newContext({
    viewport: VIEWPORTS[scenario.viewport],
    isMobile: scenario.viewport === 'mobile',
    hasTouch: scenario.viewport === 'mobile',
    storageState: scenario.auth ? storageState : undefined,
    locale: 'en-US',
  })
  const page = await context.newPage()
  resetIssues()
  attachListeners(page)
  const result = {
    name: scenario.name,
    viewport: scenario.viewport,
    path: scenario.path,
    auth: scenario.auth,
    status: 'PASS',
    failures: [],
    warnings: [],
    audit: null,
    screenshot: null,
    issues: null,
  }

  const expect = async (selector) => visible(page, selector)
  try {
    const res = await page.goto(`${BASE}${scenario.path}`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    if (res && res.status() >= 400) {
      // 404 page is an SPA route? Vite preview serves index.html for unknown paths if 404.html; tolerate 404 only on intentional not-found scenario.
      if (scenario.name !== 'not-found') throw new Error(`HTTP ${res.status()} for ${scenario.path}`)
    }
    await settle(page, 500)
    if (scenario.selector) await visible(page, scenario.selector, 15000)
    if (scenario.auth) await waitAppReady(page)
    if (scenario.run) await scenario.run(page, expect)
    await settle(page, 600)

    const audit = await auditPage(page)
    result.audit = audit

    if (!audit.title) result.failures.push('missing document title')
    if (audit.bodyLength < 20) result.failures.push('page has almost no visible text')
    if (audit.horizontalOverflow > 2) result.failures.push(`horizontal overflow: page is ${audit.horizontalOverflow}px wider than the ${scenario.viewport} viewport`)
    if (audit.bottomNav && !audit.bottomNav.inViewport) result.failures.push(`bottom nav outside viewport (top ${audit.bottomNav.top}, bottom ${audit.bottomNav.bottom}, height ${audit.bottomNav.height})`)
    if (audit.bottomNav && audit.bottomNav.height > 90) result.failures.push(`bottom nav too tall (${audit.bottomNav.height}px)`)

    if (audit.unnamedCount) result.warnings.push(`${audit.unnamedCount} visible control(s) without an accessible name: ${audit.unnamed.join('; ')}`)
    if (audit.smallTargetCount) result.warnings.push(`${audit.smallTargetCount} mobile tap target(s) under 24px: ${audit.smallTargets.join('; ')}`)

    if (state.pageErrors.length) result.failures.push(`page error: ${state.pageErrors[0]}`)
    if (state.consoleErrors.length) result.failures.push(`console error: ${state.consoleErrors[0]}`)
    const badApi = state.badResponses.filter(r => !/\/favicon\.ico/.test(r))
    if (badApi.length) result.failures.push(`HTTP error response: ${badApi[0]}`)
  } catch (e) {
    result.failures.push(e?.message?.split('\n')[0] || String(e))
  }

  // Screenshot even on failure — most useful evidence.
  const shotFile = `${String(scenariosRun).padStart(2, '0')}-${slug(scenario.name)}-${scenario.viewport}.png`
  try {
    await page.screenshot({ path: resolve(SHOT_DIR, shotFile), animations: 'disabled' })
    result.screenshot = `screenshots/${shotFile}`
  } catch { /* ignore screenshot errors */ }
  result.issues = currentIssueBucket()
  if (result.failures.length) result.status = 'FAIL'
  await context.close()
  return result
}

async function main() {
  await ensureServer()
  const browser = await chromium.launch({ headless: !HEADED })
  const results = []
  let authInfo = null
  try {
    authInfo = await loginAndSaveState(browser)
    if (!authInfo.ok) {
      console.error('AUTH FAILED:', authInfo.errors.join(' '))
    }
    const scenarios = makeScenarios().filter(s => !ONLY || `${s.name} ${s.viewport} ${s.path}`.toLowerCase().includes(ONLY))
    for (const scenario of scenarios) {
      if (scenario.auth && !authInfo.ok) {
        results.push({
          name: scenario.name,
          viewport: scenario.viewport,
          path: scenario.path,
          auth: true,
          status: 'BLOCKED',
          failures: ['skipped: review account login failed'],
          warnings: [],
          audit: null,
          screenshot: null,
          issues: null,
        })
        continue
      }
      scenariosRun++
      const r = await runScenario(browser, scenario, authInfo.storageState)
      results.push(r)
      console.log(`${r.status.padEnd(7)} ${r.viewport.padEnd(7)} ${r.name}${r.failures.length ? ` — ${r.failures[0]}` : ''}`)
    }
  } finally {
    await browser.close()
  }

  const counts = results.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1
    return acc
  }, {})
  const summary = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE,
    account: EMAIL,
    authOk: authInfo?.ok || false,
    authErrors: authInfo?.errors || [],
    counts,
    results,
  }
  writeFileSync(resolve(OUT_DIR, 'report.json'), JSON.stringify(summary, null, 2))

  const failed = results.filter(r => r.status !== 'PASS')
  const warnCount = results.reduce((n, r) => n + r.warnings.length, 0)
  const md = []
  md.push('# Website review report')
  md.push('')
  md.push(`- **When:** ${summary.generatedAt}`)
  md.push(`- **Server:** ${BASE}`)
  md.push(`- **Account:** ${EMAIL} — login ${summary.authOk ? 'OK' : 'FAILED'}`)
  md.push(`- **Result:** ${counts.PASS || 0} PASS · ${counts.FAIL || 0} FAIL · ${counts.BLOCKED || 0} BLOCKED · ${warnCount} warning group(s)`)
  md.push('')
  if (summary.authErrors.length) {
    md.push('## Authentication')
    md.push(...summary.authErrors.map(e => `- ❌ ${e}`))
    md.push('')
  }
  md.push('## Scenarios')
  md.push('')
  md.push('| Status | Viewport | Page / state | Path | Notes | Screenshot |')
  md.push('|---|---|---|---|---|---|')
  for (const r of results) {
    const notes = []
    for (const f of r.failures) notes.push(`❌ ${f}`)
    for (const w of r.warnings) notes.push(`⚠ ${w}`)
    if (!notes.length) {
      const a = r.audit
      if (a) notes.push(`title ok · no overflow · ${a.bodyLength} chars`)
    }
    const note = notes.join('<br>').replace(/\|/g, '\\|')
    const shot = r.screenshot ? `[png](${r.screenshot})` : '—'
    md.push(`| ${r.status === 'PASS' ? '✅ PASS' : r.status === 'FAIL' ? '❌ FAIL' : '⛔ BLOCKED'} | ${r.viewport} | ${r.name} | \`${r.path}\` | ${note} | ${shot} |`)
  }
  md.push('')
  if (failed.length) {
    md.push('## Failures in detail')
    md.push('')
    for (const r of failed) {
      md.push(`### ${r.name} — ${r.viewport} — ${r.path}`)
      for (const f of r.failures) md.push(`- ❌ ${f}`)
      if (r.issues?.step) for (const s of r.issues.steps) md.push(`- step: ${s}`)
      if (r.issues.consoleErrors?.length) {
        md.push('- console errors:')
        for (const c of r.issues.consoleErrors.slice(0, 6)) md.push(`  - \`${c}\``)
      }
      if (r.issues.pageErrors?.length) {
        md.push('- page errors:')
        for (const e of r.issues.pageErrors.slice(0, 4)) md.push(`  - \`${e.replace(/\n/g, ' ')}\``)
      }
      if (r.issues.badResponses?.length) {
        md.push('- failed responses:')
        for (const b of r.issues.badResponses.slice(0, 8)) md.push(`  - \`${b}\``)
      }
      if (r.screenshot) md.push(`- screenshot: [${r.screenshot}](${r.screenshot})`)
      md.push('')
    }
  }
  const warned = results.filter(r => r.warnings.length)
  if (warned.length) {
    md.push('## UI warnings (review manually)')
    md.push('')
    for (const r of warned) {
      md.push(`### ${r.name} — ${r.viewport}`)
      for (const w of r.warnings) md.push(`- ⚠ ${w}`)
      if (r.screenshot) md.push(`- screenshot: [${r.screenshot}](${r.screenshot})`)
      md.push('')
    }
  }
  writeFileSync(resolve(OUT_DIR, 'report.md'), md.join('\n') + '\n')

  console.log(`\nReport: ${resolve(OUT_DIR, 'report.md')}`)
  console.log(`Result: ${counts.PASS || 0} PASS, ${counts.FAIL || 0} FAIL, ${counts.BLOCKED || 0} BLOCKED, ${warnCount} warnings`)
  if (counts.FAIL || counts.BLOCKED) process.exitCode = 1
}

main()
  .catch((err) => {
    console.error(err?.stack || err?.message || err)
    process.exitCode = 1
  })
  .finally(() => stopServer())
