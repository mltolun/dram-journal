# Product Audit — The Dram Journal (dramjournal.online)

**Method & caveat.** Evidence-based heuristic audit from the live site (fetched
2026-12-17 — the crawlable landing fallback) plus full codebase inspection.
There is **no product analytics** in the codebase (no gtag/Plausible/PostHog/
Mixpanel/Clarity — verified by search), so behavioural claims below are
derived from implemented flows, not observed user data. Instrumenting the
funnel (Phase 4, §Metrics) is therefore recommendation zero: without it, CRO
is guesswork. Severity/effort tags: 🔴 blocking · 🟠 major · 🟡 polish.

---

# Phase 1 — Product understanding

## What it is

A free, personal **whisky tasting logbook** with a social layer: log drams
(nose/palate/5 flavour axes/star rating/photo), keep a wishlist, compare up
to 3 bottles, follow collectors, send dram recommendations, gamify with
badges/stats, and identify bottles by photographing the label (AI → catalogue
match). EN/ES, dark/light/whisky themes, PWA-style mobile layout.

## Audiences & personas

| Persona | Job-to-be-done | Where the product serves / underserves them |
|---|---|---|
| **Collector-logger** (core) | “Remember what I tasted; find patterns in what I love” | Strong: journal, flavour scores, compare, dram history, timeline, stats. Weak: no detail *page* per whisky (modal only), no filters beyond 4 cascading selects, everything loads at once. |
| **Gift-hint sharer** | “Send my partner/friend a wishlist link” | Strong: public wishlist link + per-dram shares. Weak: recipient must create an account to import — the viral artifact hits a registration wall. |
| **Social recommender** | “Tell a friend about this bottle; see what friends drink” | Present but thin: follow-by-email only, no public profiles/discover, feed is read-mostly, identity is email-derived (`alex@…`). |
| **Curator/admin** (solo maintainer) | Triage feature requests, seed catalogue/feed | Exists (avatar-menu admin panel) but invisible in IA — fine for n=1. |

## Business objectives (inferred from code — none are stated in-product)

No pricing, billing, ads, or paywall code anywhere; structured data declares
price 0 EUR; footer: *“A labour of love.”* Objectives are therefore
**activation → habit → sharing**, not revenue:

1. Primary conversion: visitor → registered → **first dram logged**.
2. Retention loop: badges, weekly recommendations, feed, streaks (DB-side).
3. Viral loop: shared dram/wishlist → import → new account.
4. Cost control: AI scan capped at 20/day/user (`ScanModal`, `DAILY_CAP`) —
   the only hard limit in the product, and it's invisible until inside the modal.

## Value proposition — is it understood in 5 seconds?

Partly. Hero title *“Every dram deserves a story”* is emotional but says
nothing about the product; the sub-head (`LandingView` hero copy) carries the
actual proposition as a feature list: *logbook — track tastings, wishlist,
compare, share*. Category: clear. **Differentiation: absent.** Nothing names
the alternatives (Untappd-style check-ins, spreadsheets, Whiskybase) or the
wedge (5-axis flavour fingerprint + catalogue + AI scan). No proof elements
at all: no user count, no testimonial, no sample journal, no catalogue-size
number (the mock says “thousands”). A sceptical visitor cannot tell why this
over a notes app. 🟠

---

# Phase 2 — Interaction & behaviour analysis

## Navigation & discovery

- Primary nav is 3 tabs (Journal / Wishlist / Feed); everything else —
  Stats, Friends, Inbox, Feature Requests, Export/Import, theme, language,
  sign-out — lives in sidebar footer links or the avatar menu. Inbox now also
  has a header icon (fixed in the preceding UX pass).
- Mobile: bottom bar (Journal/Wishlist/Feed/**More**) where “More” hides
  Stats + Friends — the two retention features are two taps deeper on the
  platform where most casual logging happens. 🟠
- Discoverability improved by labelled card actions and the compare
  selection bar, but **Feed items still lead nowhere** (save-to-wishlist is
  the only action; no whisky detail, no author profile), and editorial items
  exit the product via external links. 🟡

## Interaction patterns (what clicks actually do)

| Element | Behaviour | Issue |
|---|---|---|
| Whisky card (whole surface) | Opens view modal | Predictable now; name is a real button. Nested action buttons inside a clickable card remain a misclick risk on mobile. |
| Add (desktop) / FAB (mobile) | Opens a 2-item menu: *Search catalogue* / *Scan bottle* | +1 click before intent is known; manual entry is a third, hidden option inside the catalogue step. The two options are also visually equal despite scan being the differentiator. 🟡 |
| Catalogue step | Search → pick → form. “Add manually” is a text button under results | Returning/manual users must dismiss the catalogue metaphor every time; no “remember my choice”. 🟡 |
| Scan | Gallery/camera → preview → AI loading → result → *Review & add* (new) or *Quick add* | Quota (20/day) only revealed at step 1 inside the modal; AI wait has cancel → back to preview (good). |
| Compare select | Ring + button on card → selection bar → bottom-sheet compare | Max-3 explained via bar hint now. |
| Delete (journal) | → trash + Undo toast | Good pattern. Wishlist delete hard-deletes behind a confirm — inconsistent mental model for “the trash icon”. 🟡 |
| Share | Modal: Link tab / Send tab (audience presets, privacy toggles, message) | Powerful but dense: two jobs (public link vs private send) share one modal; defaults to *Send* from the post-save prompt, *Link* elsewhere — inconsistent entry. 🟡 |
| Panels (Stats/Friends/Inbox) | Full-screen overlays with own headers/close patterns | Three different chrome styles vs centred modals vs bottom sheet. Focus is trapped and restored (good), but each panel re-teaches its navigation. 🟠 |
| Avatar menu | 8 items incl. theme/language/sign-out | Settings gravity well: anything account-shaped hides here, including the only support channel (Feature Requests). 🟠 |

## States

- **Loading:** skeleton cards in grids, spinners in feed/scan, text states in
  catalogue search — acceptable, inconsistent in voice (skeleton vs spinner
  vs “Searching…”).
- **Error:** toast-based, mostly generic (`actionFailed`); duplicate-record
  errors now localised. Scan errors are mapped to friendly copy — but one
  string tells users to *“contact support”* when no support channel exists
  (see Phase 3, support journey). 🔴 trust issue, trivial fix.
- **Success:** toasts + badge celebrations; save flows close the modal.
  Post-save share prompt interrupts — now capped at 3 (fixed).
- **Hover/focus/active:** focus-visible rings globally, menus arrow-key
  navigable, reduced-motion respected — genuinely good baseline.

## Cognitive load

- The entry modal (`WhiskyModal`, ~1,700 lines) carries **five modes**
  (catalogue-search, scan-match, add/edit form, view, quick-log overlay +
  inline dram-log form duplication). Users meet catalogue-matching, override
  badges (“yours · ↺”), bottle counters and flavour sliders in one scroll.
  This is the product's highest-load surface and its core job. 🟠
- Two dram-logging UIs (quick-log overlay from card “+”, inline form inside
  view mode) must be learned separately. 🟡
- Users must remember: quota limits, 3-bottle compare cap, 5-day trash
  auto-delete (explained only in a tiny divider), and that “yours” overrides
  revert to catalogue values. Limits are revealed late instead of in context. 🟡

---

# Phase 3 — User journeys

## J1 · First-time visitor → activated user  🔴 highest-leverage funnel

```
Landing ──► /app?auth=register ──► submit ──► [email confirmation?] ──► login ──► empty journal ──► Add ──► first dram ──► 🎉
   ▲             │                      │              │ (dead end: no resend UI)        │              │
   └── long page, no mid-page CTA       └── validation on submit only        └── catalogue-first branch   └── share prompt / badge
```

- Entry: `/` (SEO, shared links, ads if any). Objective: understand → register.
- Friction: the page is ~6 full sections (features → showcase → compare →
  social → badges) before the second register CTA; no anchor nav, no FAQ,
  no pricing (“free” appears only in small print). Supabase email
  confirmation silently converts signup into a two-visit flow with **no
  resend button** and no guidance beyond a success line after tab-switch.
  Abandonment risk concentrates at landing scroll-depth and the
  confirm-email gap. 🟠
- Opportunity: mid-page CTA after Features, sticky compact header CTA on
  mobile (partially done), magic-link or resend-confirmation in AuthBox,
  and a demo/sample journal link as a zero-commitment trial.

## J2 · Returning logger

Entry: `/` → session redirect to `/app` (query preserved) or bookmark.
Objective: log tonight's dram in <30s. Steps: (photo/scan or catalogue
search) → form → save. Friction: catalogue-first branch for the common
“same bottle again” case; quick-log exists but is discoverable only via the
card “+”. Opportunity: “Log again” shortcuts, recents row in Add menu,
remember manual-vs-catalogue preference. 🟡

## J3 · Share recipient (viral loop)  🔴

`/share/:id` / `/wishlist/:id` → read → **Import** requires account →
`/app?auth=login&returnTo=…` → register/login → back to link → import.
Every step is implemented correctly now (returnTo honoured), but the loop's
conversion is capped by forcing account creation before any value is saved.
Opportunity: guest-save (“save to a temporary wishlist, claim on signup”)
or at minimum promise the outcome on the CTA (“Create a free account to
keep these 6 bottles”) instead of generic *Sign in to import*. 🟠

## J4 · Discovery (feed/editorial)

Entry: Feed tab. Objective: browse friends' activity + editorial.
Friction: identity is email-shaped; items can't be opened; no follow
suggestions (“people to follow” empty-state CTA now opens Friends panel —
follow-by-email still requires knowing an address). Editorial links exit
the app. Opportunity: suggested collectors, clickable whisky → share page,
“save” is present but undiscoverable as a primary action. 🟡

## J5 · Registration/onboarding

Covered in J1. Additional gaps: no password visibility on reset view, no
strength meter (hint exists on register now), no post-login orientation
(first-run gets empty states + get-started CTAs — added — but no sample
data or guided first dram). 🟡

## J6 · Lead generation / contact

**Does not exist.** No contact page, email, help centre, or FAQ; the footer
is brand + one-line copy. The only inbound channel is Feature Requests
behind the avatar menu — a feedback form being asked to double as support. 🟠

## J7 · Purchase/transaction

N/A — no monetisation surface. Strategically this is a decision, not an
oversight to silently keep: scan AI cost is the only variable cost, capped
by quota. If a paid tier ever appears, J7 will need pricing/FAQ/trust
surfaces that don't exist yet.

## J8 · Support & problem resolution  🔴

Password reset: complete. Feature requests: complete (with admin replies
arriving in Inbox). Everything else: **missing** — no resend-confirmation,
no account deletion, no data-export-except-CSV explanation, no status/
incident surface, and scan-error copy that says “contact support” into a
void. For an account-based service holding user data, the absence of
privacy/terms pages and account deletion is also a compliance/trust gap,
not just UX. 🟠

---

# Phase 4 — CTA & conversion audit

## Landing page

| CTA | Placement | Wording | Verdict |
|---|---|---|---|
| Nav “Start free” | always visible | generic but clear | ✅ keep; mobile now keeps compact text |
| Hero primary | `LandingView:33` | “Start your journal” | Emotional, outcome-light. Test: “Log your first dram — free” (names the activation action). |
| Hero secondary | equal size beside primary | “Sign in” | Competes with primary for cold visitors; returning users are a minority of landing traffic. Demote visually or replace with “See a sample journal”. 🟠 |
| Final “Create your journal” | after ~6 sections | third different label for the same destination | Terminology drift (Start free / Start your journal / Create your journal) weakens learnability. One canonical label everywhere. 🟡 |
| Mid-page | — | — | **Missing.** No CTA between hero and final block; sections with the strongest proof (compare mock, badges) end without a next step. 🟠 |

## In-app CTAs

| CTA | Verdict |
|---|---|
| Add Entry → menu (Catalogue/Scan) | Two equal choices + hidden third (manual). Make the *fastest* path primary per context: in a bar/shop context scan-first; at a desk, catalogue-first. Remember last-used. |
| Card actions | Now labelled; “Dram” (+) is still the least self-evident — “Log dram” full label at gallery width would test better. |
| Compare (selection bar) | Good: contextual, explains the missing-pick state. |
| Empty-state CTAs | Now present; journal empty-state offers 3 options equally — rank Add first, scan second, import tertiary. ✅ mostly. |
| Scan: Review & add / Quick add | Correct hierarchy now (review primary). “Quick add” should state its consequence (“saves with catalogue flavour data”) — it silently inherits catalogue scores as if personal. 🟡 |
| Share import (public pages) | “Sign in to import” is the weakest wording on the viral path (see J3). Rename to the outcome + free. 🟠 |
| Post-save share prompt | Capped at 3 (fixed). Still interrupts the success moment; A/B against a toast-with-Share-action. |
| Feed/Inbox save | New; label consistency (“Add to my Wishlist”) ✅. |
| Recommendations add | Index-keyed state can mislabel after dismissals; add “Why this?” expansion for the clamped reason text. 🟡 |

## CRO principles

- One primary action per view holds in-app; it breaks on the landing hero
  (two equal CTAs) — fix first.
- Risk-reversal copy exists (“No credit card”) but is 0.68rem small print;
  worth elevating next to the primary CTA, paired with “Free forever” if true.
- Social proof is the largest missing conversion asset: counts, a sample
  journal, or one testimonial would do more than another feature section.

## Metrics (instrumentation plan — prerequisite to all CRO)

None exist today. Minimum viable funnel, privacy-light (self-hosted or
cookieless analytics), events: `landing_cta_click{placement,label}` ·
`auth_submit{tab,result}` · `email_confirm_required` · `first_whisky_saved`
· `add_path{catalogue|scan|manual}` · `scan_started/completed/quota_hit` ·
`share_link_created` · `share_import{guest→account}` ·
`feed_save` · `inbox_import` · `compare_created` · `day1/day7_return`.
Without `add_path` and `email_confirm_required` you cannot see your two
biggest leaks.

---

# Phase 5 — Information architecture & content

## Sitemap (actual)

```
dramjournal.online/
├── /            Landing (single long page, no section anchors, no FAQ)
├── /app         Auth overlay OR app shell ── 11 destinations hide here as overlays:
│                Journal · Wishlist · Feed (tabs)
│                Stats · Friends · Inbox · Feature Requests · Admin (panels)
│                WhiskyModal · ShareModal · ScanModal · Compare sheet · Quick-log
├── /share/:id        Public dram
├── /wishlist/:id     Public wishlist
├── /reset            Password reset
└── /:pathMatch(.*)   404 (clean, single recovery link)
```
`sitemap.xml` lists only `/`. Share/wishlist are noindexed (correct for
privacy), but then the product's public surface has **zero crawlable
content pages** — discovery depends entirely on the landing page. 🟠

## Structural problems

1. **Two taxonomies share one nav slot.** Journal/Wishlist are *objects*;
   Feed is *activity*; Stats/Friends are *destinations* demoted to a
   sidebar footer / mobile “More”. Users think “where do I log / what do I
   want / what's happening / how am I doing” — four peers, three slots. 🟠
   Fix direction: promote Stats (or a Profile) to a 4th tab; keep Friends
   inside Feed's orbit (“Following” header) instead of a separate panel.
2. **Overlays are unaddressable.** Panels have no URLs: can't link a friend
   to your stats, can't deep-link Inbox, back-button exits the app instead
   of the panel (URL-synced tabs mitigate this partially now). 🟡
3. **Naming drift.** Same destination labelled “Start free / Start your
   journal / Create your journal”; entry points named Add Entry / FAB-plus /
   “＋ Add”. “Dram” is brand vocabulary used as UI vocabulary everywhere —
   charming for enthusiasts, a barrier for the curious beginner the landing
   page courts. Gloss once (“a dram = one pour/tasting”) in onboarding. 🟡
4. **Search is three different things:** global journal search (contextual
   per tab now), catalogue search (inside Add), friend search (inside
   Share). Same verb, three mental models, no cross-results. Acceptable at
   this scale; document the intent in placeholders (partly done). 🟡
5. **Missing content architecture:** no Privacy, Terms, About, FAQ, Help,
   Contact, or account-deletion surface; landing footer has no links at
   all. For a service storing accounts/photos this is the IA's biggest hole. 🔴
6. **Relationships are implemented but not expressed:** bottle → its dram
   history (modal), country → filtered journal (now clickable), sender →
   shared bottle (Inbox save), wishlist → public link. Missing: bottle →
   public share page from Feed (no route), author → profile, recommendation
   → why. The graph exists in data; the IA surfaces only half of it. 🟡

---

# Prioritised roadmap

| # | Action | Impact | Effort |
|---|---|---|---|
| 1 | Add privacy-light analytics + the event taxonomy above | 🔴 unblocks all CRO | S | **[done]** `src/lib/analytics.js` (local queue, optional `VITE_ANALYTICS_ENDPOINT` beacon; wired: landing CTAs, auth, add_path, whisky_saved/isFirst, scan lifecycle+quota, share created/imported, guest save/import, feed/inbox saves, compare, CSV import, app_open) |
| 2 | Support/legal minimum: Privacy, Terms, Contact, Help/FAQ, resend-confirmation, delete-account | 🔴 trust/compliance | S–M | **[done]** `/privacy` `/terms` `/help` (footer + LegalView nav), resend-confirmation in AuthBox, avatar-menu “Delete my data…” (wipes whiskies/photos/dram logs/messages/subscriptions/feed rows, then signs out) |
| 3 | Landing: demote hero secondary CTA, one canonical register label, mid-page CTA after Features + proof element (sample journal/counts) | 🟠 activation | S | **[done]** hero secondary → sample-journal link; single canonical label “Start your journal / Empieza tu diario” across nav/hero/mid/final; mid-page CTA after Features. ⚠️ verify the `support@dramjournal.online` mailbox exists |
| 4 | Guest-save on share/wishlist pages (claim-on-signup) | 🟠 viral loop | M | **[done]** on-device guest wishlist (`dj_guest_wishlist`), imported at sign-in with dedupe + toast |
| 5 | Promote Stats/Profile to primary nav; fold Friends into Feed; kills the mobile “More” junk drawer | 🟠 IA clarity | M | **[done]** Stats is a 4th sidebar/bottom-nav destination; Friends button lives in the Feed toolbar; mobile More now carries only Friends |
| 6 | Add-menu remembers last path + recents; scan-first ordering on mobile | 🟡 time-to-first-dram | S | **[done]** last-used path (catalogue/scan/manual) persisted (`dj_add_path`), tagged in both menus. **Recents row: still open** |
| 7 | Public/sample journal + crawlable content (sample drams) for SEO/discovery | 🟡 acquisition | M | **[done]** `/sample` linked from hero/mid-CTA/footer + sitemap (noindexed demo content). Real crawlable content pages: still open |
| 8 | Bottle detail as a route (`/app?whisky=`) so Feed/Inbox/Stats can all link to it | 🟡 graph completion | M | **[done]** own-journal bottles deep-link via `?whisky=<id>` (opens view modal, cleared on close). Feed items are other users' bottles — they save to wishlist instead of opening |

*Companion doc: `docs/UX_REDESIGN.md` (visual system + data architecture).*
