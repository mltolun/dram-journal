# UX/UI redesign notes

Status key: **[done]** shipped in code · [next] proposed, not yet built

## Colour

Brand amber + peat is the identity — keep it, but spend it more deliberately.

- [done] Contrast fixes: dark-theme `--peat-light` lifted `#A89480 → #B7A48D`,
  light-theme deepened `#6E5F52 → #5F4C3E` (secondary text was failing on both).
- [done] Semantic tokens (`--danger`, `--success`, `--info`) used consistently;
  destructive actions now always render `--danger` (confirm dialog, delete).
- [next] Reserve amber for *primary/selected* only. Today amber borders/outlines
  appear on passive containers too, which dilutes the "this is selected" signal
  (compare selection, active tab). Comparison colours (`COLOR_HEX`) should be the
  only other saturated hues, assigned per-item, not per-component.
- [next] Type badges (scotch/irish/bourbon/japanese) are the right idea —
  extend the same hue-per-category pattern to Feed tags and flavour ticks so
  colour starts to mean something learnable across screens.

## Typography

- [done] Base type 14px/1.5 → **15px/1.55**, Inter `ss01/cv11` features on.
- [done] **12px floor**: every `font-size` below 0.75rem/12px across all
  components was raised (28 files). Badges/labels previously sat at 8–11px.
- [next] Formalise a scale on the existing tokens: `--text-xs 12 / sm 13 /
  base 15 / lg 18 / xl 24`, JetBrains Mono reserved for data (counts, ABV,
  dates) — mono is currently also used for uppercase labels, which reads
  "terminal" and slows scanning. Labels should be Inter 600 uppercase-xs.

## Shapes & spacing

- [done] Radius tokens `--radius-sm/md/lg/xl/pill` (8/12/16/22/999) and
  spacing tokens `--space-1..6` in `global.css`; cards 12→16px, modals 16→22px,
  toasts pill-shaped, inputs/buttons ≥40px touch targets (`--touch-min`).
- [next] One elevation language: cards flat + hairline border, sheets/modals
  lifted. Panels currently mix full-screen takeovers (Stats, Friends),
  bottom sheets (Compare) and centred modals (Share) — standardise on
  page-for-browsing (Stats/Friends/Inbox) vs sheet-for-editing (entry, share).
- [next] 4px spacing grid enforced by tokens in new code; legacy scoped
  styles migrate opportunistically, not in one big-bang rewrite.

## Data architecture (client state)

Ownership rules after this refactor — one home per kind of state:

| Kind | Home | Examples |
|---|---|---|
| Server data | Supabase via composables (`useWhiskies`, `useFeed`, …) holding module-level refs | whiskies, dram_logs, feed, inbox |
| Navigation state | **URL query** (`/app?tab=&view=&q=&country=&sort=`) | tab, view mode, search, filters, sort |
| Preferences | `storage.js` keys `dj_*` | locale, theme, tab, view, share-prompt suppression |
| Transient UI | component refs only | open panels, FAB, lightbox |
| Cross-cutting services | singletons mounted in `App.vue` | `useToast` (+action toasts), `useConfirm`, `useDialog` stack, badges |

- [done] Tab/view/search/filters/sort sync to the URL (refresh, back-button
  and shared links restore the screen); tab+view mirrored to localStorage.
- [done] `window.confirm` → promise-based `useConfirm` + `ConfirmDialog`;
  reversible deletes use toast **Undo** instead of a blocking confirm.
- [done] Duplicate-whisky errors carry `code: 'already-exists'` so UI layers
  localise the message instead of leaking hardcoded English.
- **[done, migration pending apply]** `supabase/migrations/20261217_add_whisky_abv.sql`
  adds `whiskies.abv text` + backfill from folded age strings. ⚠️ Apply it to the
  hosted project, *then* remove the `abv` strip in `useWhiskies.js` and the
  age-folding in `WhiskyModal.save()` — until then the client strips `abv`
  so inserts can't fail against an un-migrated DB.
- **[done client-side]** Grids now reveal incrementally (60-at-a-time “Show
  more”, reset on filter/tab/search change). [next] server-side pagination
  (`range()` + load-more / virtualised grid) and removing the per-card
  `dramLogs.filter` (O(n·m)) once collections pass ~200 — `loadWhiskies`
  still fetches everything.
- [next] **CSV import** now round-trips the export format
  (`parseWhiskyCSV`); a follow-up could map third-party tracker columns by
  header synonyms (already partially handled).
- [next] Optimistic updates for delete/move (today waits on the round-trip);
  with Undo-toasts this becomes free locally.

## Interaction notes

- Icon-only actions now carry visible text labels on cards (Log dram / Share /
  Compare / Trash); tooltips remain as enhancement, never the only label.
- Selection has a persistent bottom bar (count + hint + Compare + Clear)
  instead of relying on discovering a ring on each card.
- Keyboard: `/` focuses search globally; dialogs already trap focus and
  restore it (`useDialog`); Esc closes topmost layer only.
