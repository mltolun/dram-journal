---
name: Website Review
description: Review every page and major UI state of the website in a real browser after any change — desktop and mobile, signed out and signed in. Catches runtime/network errors, broken data views (timeline, feed, stats), layout overflow, and UI/accessibility regressions, with screenshots and a pass/fail report.
---

# Website Review

Use this skill after **any** frontend change (components, styles, routes, data
composables, locales, migrations that affect the UI) and whenever asked to
"review the site", "check all pages", or "make sure the UI still works".

## Best approach

Static tests and builds do not render the app, so they miss broken async views,
empty/broken data panels, missing Supabase columns, CSS overlaps and mobile
overflow. The reliable approach is a **real browser smoke review of the
production build**:

1. **Gate on static checks** — unit tests + production build.
2. **Drive the built app with Playwright** against `vite preview`.
3. **Cover the full inventory**, not just the page you touched:
   - every route in `src/router.js` (including 404 and missing-share states);
   - both signed-out and signed-in states;
   - every `AppView` tab and view toggle: journal gallery/list/timeline,
     filters, wishlist, feed, stats, header menu;
   - mobile-only UI (bottom nav, More popover, tap targets);
   - both desktop (`1440×900`) and mobile (`390×844`) viewports.
4. **Fail on real regressions**: uncaught page errors, `console.error`, HTTP
   ≥400, missing expected views/selectors, horizontal overflow, bottom nav out
   of viewport, empty page text.
5. **Warn and inspect visually**: unnamed controls, mobile tap targets under
   24px, and screenshots. Read the screenshots when layout or styling changed.
6. **Write evidence** (report + screenshots) so a pass is never claimed without
   output.

## Workflow

Run from the repo root:

```sh
npm test
npm run build
npm run review:ui
```

`review:ui` runs `.opencode/skills/website-review/scripts/review-website.mjs`.
It starts `vite preview` automatically on a free local port (reusing
`127.0.0.1:4173` only when that is already the Dram Journal app, or using
`REVIEW_BASE_URL`), signs in with the demo review account, writes
screenshots and `report.md` / `report.json` to
`.artifacts/website-review/<timestamp>/`, and exits non-zero on any FAIL or
BLOCKED scenario.

First-time setup on a new machine:

```sh
npm install
npx playwright install chromium
```

If the review account does not exist yet, create it with:

```sh
node scripts/create-demo-user.js
```

Override configuration with env vars:

| Variable | Purpose |
|---|---|
| `REVIEW_BASE_URL` | Review an already-running server instead of spawning preview |
| `REVIEW_EMAIL` / `REVIEW_PASSWORD` | Review account (defaults to demo account) |
| `REVIEW_ONLY` | Substring filter, e.g. `REVIEW_ONLY=timeline` for a fast loop |
| `REVIEW_HEADED=1` | Watch the browser run |
| `REVIEW_SHARE_ID` / `REVIEW_WISHLIST_SHARE_ID` / `REVIEW_PROFILE_ID` | Real IDs so share/profile pages render populated states |

Never point this at a real user's account or click destructive/save actions —
the review is read-only against the demo account and dismisses dialogs.

## Reading the result

- **FAIL** — must be fixed before finishing. Open the linked screenshot and
  the console/page/network details in `report.md` / `report.json`.
- **Do not dismiss an empty timeline/feed/stats view as "no data".** Check
  whether the demo account has data for that panel and inspect the console /
  network error. Broken async components, RPCs or new DB columns show up here.
- **BLOCKED** — login failed or the preview server did not start; fix the
  environment before concluding anything.
- **Warnings** — inspect the screenshots. Fix controls with no accessible
  name and mobile tap targets that are hard to hit. Existing acceptable
  exceptions should not be silently ignored; note them in the final summary.

## Extending coverage

Whenever you add a route, tab, view toggle, modal or major panel, add it to
`makeScenarios()` in the review script with:

- its path and a selector that only exists when the view rendered;
- an `async run(page, expect)` interaction block for key clicks (tabs, toggles,
  opening/closing modals) and a check that real content or a legitimate empty
  state is present, not a loading spinner/error alert.

Keep the review deterministic: no writes, no external email/scan flows, no
fixed sleeps where a locator wait works.

## Manual UI checklist (for changes with visual impact)

Open the generated desktop and mobile screenshots and check:

- spacing, alignment, no clipped/overlapping text or controls;
- long strings still fit (switch language to Spanish with the header menu
  language toggle or `dj_locale=es`);
- light and dark themes remain readable;
- modals/panels scroll and can be closed with Escape or the close button;
- fixed elements (header, bottom nav, FAB, toasts) do not cover primary
  content or each other;
- focus states, labels and disabled states are clear.
