# Engagement Systems Review — Recommendations, Whisky Profiles, E-mail, Gamification, News

Scope: the offline/retention machinery behind the journal. Evidence from
`scripts/`, `.github/workflows/`, `src/composables/useBadges.js`,
`src/lib/streak.js`, `src/components/RecommendationsPanel.vue`, `FeedPanel.vue`.
Severity: 🔴 correctness/trust · 🟠 major · 🟡 polish.

---

## 1. Recommendations (`scripts/generate-recommendations.js`, Mon 07:00 UTC)

### How it works today
For users with ≥3 journal entries: build a text prompt from the **entire
journal**, shuffle the catalogue down to ~50 candidates (preferred types
first), ask Gemma 3 27B to pick exactly 3 and score them, then re-match the
picks to catalogue rows in 4 fuzzy passes to recover `catalogue_id`/`photo_url`.
Users with <3 entries get 3 random catalogue bottles priced ~€50. Results are
upserted into `recommendations.payload` and mailed in the weekly combined
e-mail. The panel (post-overhaul) supports Add-to-wishlist and Dismiss —
**neither signal is stored anywhere**.

### What's wrong
- 🔴 **The model invents the data that matters.** The prompt's catalogue
  lines contain only name/distillery/type/region — yet the schema asks the
  model to return age, price, origin *and all five flavour scores*. Enrichment
  overwrites only name/distillery/photo/id; invented scores/prices ship to
  users. The real catalogue rows (with researched attrs + price bands) are
  already loaded in memory and ignored for these fields.
- 🔴 **Fuzzy matching can silently substitute bottles.** Pass 3 matches on
  distillery alone when a distillery has exactly one catalogue entry; pass 2
  takes the first hit. A "matched" recommendation may be a different
  expression than the model (or the user) thinks.
- 🟠 **LLM-as-ranker over a random 50.** The shortlist is a biased shuffle
  (`sort(() => Math.random() - 0.5)`) of preferred types — the model can only
  pick from a random slice, results vary run-to-run for identical tastes, and
  every user's weekly call re-ranks from scratch. Meanwhile the product's
  data model (5-axis scores on every bottle) is *perfect* for deterministic
  content-based filtering, which is reproducible, explainable and free.
- 🟠 **"Taste profile" is polluted.** Prompt lines use merged whisky rows, so
  catalogue-default flavour scores count as the user's own palate; all
  entries weigh equally (no recency, no rating-centring — a 1★ counts nearly
  as much as a 5★), `rating || 3` treats unrated as neutral-positive, and
  `dram_logs` (re-tastings, per-dram ratings) are ignored entirely.
- 🟠 **No feedback loop.** Dismiss/add in the panel are local component
  state. Nothing records impressions → the same bottle can be re-recommended
  weekly, dismissals teach nothing, and there is no add-rate/CTR metric to
  know if recommendations work at all.
- 🟡 **New-user fallback fakes personalisation.** Random ~€50 bottles for
  <3-entry users, with an identical generic reason sentence, presented in the
  same UI as the personalised picks. (Comment says 5, code picks 3.)
- 🟡 **Cost/scale:** all users + all whiskies + full catalogue fetched weekly;
  sequential per-user loop with 1s sleeps and up to ~9 DB queries per user
  during enrichment — despite the catalogue already being in memory.

### Target design
1. **Deterministic retrieval first, LLM last (or never).** Build the user
   vector from *user-scored* entries only: rating-centred weights
   (`rating − 3`, min 0.25 for unrated-but-scored), recency decay (~1yr
   half-life), shrinkage toward the type centroid when data is sparse.
   Score the full catalogue by distance to that vector, then apply
   constraints: exclude owned/wishlist/**previously shown or dismissed**,
   cap per-distillery/type repeats, 2 exploitation picks + 1 exploration
   pick (adjacent cluster, e.g. loves sherried sweetness → a contrasting
   bourbon-cask pick). Price tier learned from the journal's own `price`
   bands; never invented.
2. **Reasons are templated from evidence**, not generated:
   *"You rated Kilkerran 12 ★5 — this matches its peat + coastal profile
   at a lighter body."* If an LLM writes reasons, give it only the chosen
   catalogue rows + top neighbour bottles, temperature ≤0.3, and discard
   every field except the sentence.
3. **Record impressions**: `rec_impressions(user_id, catalogue_id, shown_at,
   action)` fed by panel events (view/add/dismiss + dismiss reason:
   owned/too smoky/price/not interested). Weekly job reads it; the panel
   writes it. This alone fixes repetition and gives you CTR.
4. **New users:** label the fallback honestly ("Popular starters") or add a
   30-second taste onboarding (pick 3 flavour words / rate 3 familiar
   bottles) to seed the vector — the latter doubles as activation.
5. Cache the catalogue score pass once per run (it's user-vector × catalogue
   matrix math, trivial in memory); delete the 4 fuzzy passes.

**KPIs:** add-rate per impression, dismiss-rate by reason, % of recs that
become journal entries within 30d, email click-through (see §3).

---

## 2. Whisky flavour profiles (catalogue `dulzor…especiado`, nose, palate)

### How it works today — two pipelines
- **Legacy** (`generate-flavor-profiles.js`, manual dispatch): Gemma scores
  from *model memory*, no sources. Rows with `status IS NULL` only.
- **Current** (`research-flavor-profiles.js`, daily 02:00 UTC, batch 250):
  TinyFish search → fetch up to 6 pages → Gemma extracts scores **from the
  fetched text only**, citing source ids that are mapped back to URLs in
  code. Writes only if `found` + ≥1 cited source + confidence ≥0.6 + **all
  five scores present**; previous values snapshot to `flavor_previous`
  (single slot). Re-researches rows older than 90 days. This pipeline's
  design (grounding, citations, snapshot) is genuinely good.

### What's wrong
- 🔴 **Self-reported confidence is uncalibrated.** The same model that
  extracts also grades itself; `decideUpdate` trusts ≥0.6 blindly, and
  all-or-nothing gating (one null axis ⇒ discard everything, including good
  nose/palate) wastes most of the signal in thin-source cases. There is no
  gold set or agreement check to tune the threshold against reality.
- 🟠 **Expression identity is prompt-enforced, not verified.** Ranking uses
  name tokens, but nothing programmatically checks that fetched pages are
  the same expression (age statement, ABV, bottling). Same-distillery
  neighbours leak in; the model is merely *asked* to ignore them.
- 🟠 **Provenance is stored but never shown.** Rows carry
  `flavor_sources`, `flavor_confidence`, `flavor_researched_at`,
  `flavor_method` — the UI surfaces none of it. Users can't tell a
  web-researched profile from a legacy model-memory one, and there is no
  "suggest a correction" path.
- 🟡 **History depth = 1.** Each overwrite replaces `flavor_previous`; a bad
  run 90 days later destroys the last good rollback. No `flavor_model`
  stamp, so cross-model drift is invisible.
- 🟡 **Quota-shaped quality:** fetch waves stop at 2 usable sources and
  excerpts cut at the first "nose/palate" keyword (English-only keywords);
  retailer pages burn fetch quota before the ≥400-char filter discards them.
- 🟡 The legacy generator still exists and is dispatchable; a manual run
  with `SINGLE_ID` can clobber a researched profile with model-memory scores.

### Target design
1. **Retire the legacy pipeline** (workflow + script), or hard-guard it to
   never touch `flavor_method = 'web-research'` rows.
2. **Per-axis extraction**: ask for confidence *per axis*, apply axes
   independently (threshold per axis), always keep nose/palate when cited.
3. **Programmatic identity check** before the model call: require the
   distillery token and age token (when present) in page title/excerpt;
   reject ABV-mismatched pages when both sides state ABV.
4. **Calibration harness**: hand-score ~50 catalogue bottles (you + one
   friend, or Whiskybase community scores as reference), run extraction as
   a benchmark job (`benchmark-models.js` is the seed), report MAE per axis
   per model/prompt version; gate threshold changes on it. Stamp
   `flavor_model` + prompt version on every write.
5. **Append-only history**: `flavor_versions` table (or array capped at 10)
   instead of a single snapshot slot.
6. **Surface provenance** in the catalogue pick/view: "Researched profile ·
   3 sources · 2026-11" with source links, and a quiet "Profile seems
   wrong" action. Aggregate user overrides ("yours" badges in the journal)
   vs catalogue scores into a drift report — free human QA queue.
7. Few-shot scale anchors in the prompt (2–3 reference expressions per axis
   level) to stabilise the 0–5 scale across models/runs.

**KPIs:** % catalogue with `web-research` profiles, mean confidence,
override rate per bottle (drift), benchmark MAE.

---

## 3. E-mail to subscribers (Resend; 3 streams)

### How it works today
- **Weekly digest** (Mon 07:00 UTC): 3 recommendations + up to 20 follower
  activity items, HTML+text, EN/ES, ISO-week dedupe, honours
  `email_prefs.weekly`.
- **Notifications** (cron ×3/day over a DB queue): follow request/accepted,
  direct message, badge earned — deep-linked via `/app?open=…`.
- **Re-engagement** (daily): RFM-ish segments (at-risk 7–14d, lapsed
  15–30d, churned 30d+), streak-expiry warnings Thu–Sun, badge-proximity
  nudges (≤3 away), preferred send-day, 7-day cap per stream, sunset after
  3 ignored churned e-mails. Preferences live in `user_metadata.email_prefs`
  {weekly, reminders, activity}, missing = on.

This is more sophisticated than most hobby products. The gaps are measurement
and coordination, not effort.

### What's wrong
- 🔴 **No open/click feedback exists.** Resend sends; nothing ingests
  webhooks. "Un-actioned" for the sunset policy is a sent-counter proxy, so
  segmentation can't learn, subjects can't be tested, and nobody knows if
  the Monday e-mail works. (You now have in-app analytics for app events —
  e-mail has none.)
- 🟠 **No cross-stream frequency budget.** Each stream caps itself, but a
  user can get weekly digest + badge mail + streak warning on the same day.
  One global rule (e.g. ≤1 non-transactional e-mail/day, digest wins) and a
  single send-calendar would fix the pile-up.
- 🟠 **Send time is timezone-naive.** Monday 07:00 UTC lands Sunday evening
  in the Americas. `locale` is stored per user; timezone is not — capture
  it at sign-up (`Intl.DateTimeFormat().resolvedOptions().timeZone`) and
  send local morning.
- 🟠 **Bulk-sender compliance:** no `List-Unsubscribe` (one-click) header —
  required by Gmail/Yahoo for bulk senders since 2024. The in-app prefs
  link exists in footers; add the header + a signed one-click endpoint.
  Verify SPF/DKIM/DMARC alignment for `hello@dramjournal.online` while there.
- 🟡 **Onboarding is a segment, not a sequence.** Zero-entry users surface
  only via the re-engagement "onboarding" subject; there is no D0 welcome
  ("log your first dram", scan tip), D2 (if empty: catalogue search demo),
  D7 (if still empty: import CSV / sample). Activation e-mails are the
  highest-ROI mail most products send.
- 🟡 **Template maintenance:** ~650-line string-template scripts per stream,
  EN/ES duplicated, emoji-icon helper. Any copy change touches 3 files +
  locales. Consolidate into one builder (header / rec-card / activity-row /
  footer) with locale dicts in one place.
- 🟡 **Badge e-mail latency:** badge → queue → next cron (up to ~a day).
  Fine, but the in-app celebration already fired; the e-mail then reads as
  old news. Either send within the hour (more frequent queue drain for
  `badge_earned`) or drop badge e-mail and keep the in-app moment.

### Target design
1. Resend webhook → `email_events(user_id, kind, event, ts)` (delivered/
   opened/clicked/bounced/complained). Feed opens/clicks into: sunset
   policy (real inaction), global frequency budget, subject A/Bs
   (personalised weekly subject: *"3 drams for a peat lover + 2 from friends"*).
2. Global send budget + priority order per day: transactional (DM, follow)
   > weekly digest > streak warning > badge proximity > winback.
3. Local-morning sends via stored timezone; quiet hours respected.
4. `List-Unsubscribe` header + `/unsubscribe?kind=` signed link (sets the
   same `email_prefs` without login).
5. Proper onboarding sequence (3 e-mails, gated on first-entry state) —
   and reuse it: the same content blocks power an in-app checklist.
6. Positive loops: "Your dram got its first like/save" style mails when
   social features grow; monthly "your passport/distillery map grew"
   recap generated from data you already compute in Stats.

**KPIs:** delivered→opened→clicked per stream, unsubscribe/complaint rate
(<0.1% target), activation rate of D0 cohort, winback reply rate.

---

## 4. Gamification & engagement

### How it works today
8 badges (`useBadges.js`): First Dram, Tenner (10), Century Club (100),
Globe Trotter (5 countries), Peat Freak (10 bottles smokiness ≥4), The
Critic (50 ratings), Flavor Archaeologist (all-5-attrs on 20), Social
Butterfly (5 followers). Progress in sidebar + phone strip; unlock →
celebration toast + e-mail; weekly tasting streak (`streak.js`, mirrored
in the re-engagement script); passport by country/continent in Stats.

### What's wrong
- 🔴 **Badges can be earned from catalogue data, not behaviour.** Progress
  counts merged rows: a catalogue pick arrives with all five attrs filled,
  so Flavor Archaeologist (and much of Peat Freak) progresses without the
  user scoring anything. The Critic/Tenner/Century reward *volume* —
  50 ratings and 100 entries incentivise junk entries over thoughtful ones.
- 🟠 **The ladder has cliffs.** Nothing between 10 and 100 entries; the
  50-rating Critic is a desert for casual users. Streaks — your only
  habit mechanic — aren't badges at all (no 4/12/26-week milestones).
- 🟠 **Badges are socially invisible.** They appear only in the owner's
  Stats. There's no public profile, so earning Social Butterfly can't be
  shown to the five humans who granted it. Gamification without an audience
  is just a progress bar.
- 🟡 **Passport taxonomy is hand-rolled free text.** `origin` is typed
  prose; continent mapping is a hardcoded ~35-country table and everything
  else falls into "Rest of World" (so does a typo). Normalise catalogue
  `country` to a controlled list and derive continents from it.
- 🟡 **Streak is unforgiving and silent most of the week.** One missed week
  zeroes it; the only in-app presence is the phone strip. No freeze,
  no "log a dram from your wishlist to keep it alive" bridge, no monthly
  recap. The e-mail warning (Thu–Sun) is well-timed but purely loss-framed.
- 🟡 No goals/challenges: no weekly prompt ("one new country this month"),
  no collection quests (Islay tour = 5 distilleries), no seasonal events.

### Target design
1. **Integrity first:** progress counts *user-authored* signals only —
   attrs the user set/overrode, dram_logs for tasting badges, ratings from
   dram entries. (Requires knowing which attrs are user-set: store a
   `user_scored` flag or diff vs catalogue at earn-time.)
2. **Rebuilt ladder** (~15 badges, tiers every ~2×):
   *Getting started:* First Dram → First Photo → First Scan → Shared a Dram.
   *Volume:* 5 / 10 / 25 / 50 / 100 entries.
   *Craft:* Complete Profile (all attrs + notes on one entry) → 10× →
   Repeat Taster (5 re-tastings of one bottle) → Wishlist→Shelf (3 conversions).
   *Exploration:* 3 Countries → 5 → 8; a new **type** tried (bourbon/japanese
   firsts); Peat/Rich/Sherry specialist tracks at 5/15 with *user* scores.
   *Habit:* Streak 4 / 12 / 26 weeks. *Social:* First Follower → 5 → shared
   dram received.
3. **Monthy quest/challenge** (one at a time, opt-out-able): "November —
   log a dram from 2 new countries", surfaced in the phone strip + digest
   e-mail. Reuses the badge-progress machinery; rotate from a small pool.
4. **Make it visible:** shareable badge cards (score-card image/link like
   the existing share pages), and — bigger investment — minimal public
   profiles (avatar-less by design: name handle, passport, badges) so
   followers have something to see. Handle creation also fixes the
   email-as-identity awkwardness in the feed.
5. **Streak softening:** one "freeze" earned per 4-week milestone; streak
   bridge prompts that count wishlist→journal conversions, not just new logs.

**KPIs:** D7/D30 retention by badge-proximity cohort, quest completion
rate, % entries user-scored (quality proxy), streak-break recovery rate.

---

## 5. News / editorial feed (`fetch-editorial-feed.js`, daily 07:00)

### How it works today
~10 RSS sources → keyword classification (news/event/award/announcement) →
dedupe by URL against stored rows → insert; prune >60 days. In-app, Feed
interleaves editorial cards chronologically with follower activity.

### What's wrong
- 🟠 **Chronological interleave buries the social graph.** For users who
  follow few people, the feed is mostly news-site headlines — the product's
  own community signal drowned by an RSS reader. Editorial consuming the
  engagement surface is the classic mistake here.
- 🟠 **Dedupe is URL-only.** The same syndicated story from 3 outlets =
  3 cards. No title-similarity dedupe, no source weighting, keyword
  classification is brittle ("award" in a headline about awards-season
  travel → wrong type).
- 🟡 **Events don't expire.** Past events stay until the 60-day prune;
  event rows have `event_date` but the feed doesn't hide elapsed ones.
- 🟡 **Zero personalisation or feedback.** A Speyside-malt drinker and a
  bourbon collector get identical news; clicks aren't tracked (in-app
  analytics can capture editorial clicks cheaply); nothing ties news to
  the catalogue ("new release matches your wishlist" is the killer feature
  this data almost supports).
- 🟡 Source list is generalist RSS — no whisky-release/IB-specific sources
  where the actual "news" (new bottlings, auctions) lives.

### Target design
1. **Separate the lanes:** Feed = people (social only, ranked), plus a
   "News" segment/filter — or cap editorial at 1 card per 5 social items
   with a visual divider. Never let outlets outnumber friends.
2. **Dedupe by normalised title** (token Jaccard ≥0.55 ⇒ same story; keep
   highest-quality source), drop events whose `event_date` passed,
   source-quality weight in ranking.
3. **Personalise:** score editorial items against journal types/regions/
   wishlist distilleries; surface matches ("Launch mentioned: …" near your
   wishlist). Track clicks via existing analytics `track()`.
4. **Bridge to catalogue:** when a news item names a catalogue distillery/
   bottle, render an "in your journal / add to wishlist" chip on the card —
   turns news consumption into the core loop instead of an exit.

**KPIs:** editorial click rate, social-vs-editorial engagement split,
% sessions where feed is the entry tab.

---

## Prioritised roadmap

| # | Change | Impact | Effort |
|---|---|---|---|
| 1 | Recommendations: deterministic scoring over full catalogue; catalogue fields always from DB; delete fuzzy passes | 🔴 accuracy/trust | M |
| 2 | `rec_impressions` feedback loop (shown/added/dismissed+reason) consumed by the weekly job | 🔴 measurement + relevance | S–M |
| 3 | E-mail: Resend webhook ingestion + global frequency budget + List-Unsubscribe | 🔴 deliverability + learning | M |
| 4 | Profiles: retire legacy generator; per-axis confidence/partial updates; identity pre-check | 🟠 data quality | M |
| 5 | Gold-set benchmark for flavour extraction (MAE per axis) + `flavor_model` stamp | 🟠 calibration | M |
| 6 | Gamification integrity: count user-authored signals only; add ladder tiers + streak badges | 🟠 motivation quality | M |
| 7 | Onboarding e-mail sequence (D0/D2/D7 gated on first entry) | 🟠 activation | S |
| 8 | Feed lanes: social-first ranking, title dedupe, expired-event prune, editorial filter | 🟠 engagement surface | S–M |
| 9 | Timezone-aware send times (store tz at signup) | 🟡 relevance | S |
| 10 | Profile provenance UI (sources/confidence) + "profile seems wrong" → drift report | 🟡 trust | S–M |
| 11 | Monthly quest rotating from badge machinery; shareable badge cards | 🟡 retention/social | M |
| 12 | News↔catalogue bridge chips; personalised editorial scoring | 🟡 conversion of attention | M |
| 13 | Public minimal profiles (handle/passport/badges) | 🟡 social gamification | L |

*Companions: `docs/PRODUCT_AUDIT.md`, `docs/UX_REDESIGN.md`.*

## Implementation status (2026-12-18)

Implemented in code (375 tests green): deterministic recommendations +
impression loop (#1–2), per-axis flavour extraction + identity check +
legacy retirement + gold benchmark harness (#4–5), badge integrity + ladder
+ streak badges + monthly quest + shareable badges (#6, #11 partial),
staged onboarding variants (#7), feed lanes/ranking + title dedupe +
event expiry + catalogue-match chips (#8, #12), timezone capture +
local-Monday weekly gate (#9), provenance UI + correction reports (#10),
public profiles via opt-in RPC (#13).

Voice overhaul (2026-12-18, follow-up): all subscriber e-mail copy rewritten
playful and action-oriented — question-led subjects (“Found you three drams —
fancy a peek? 🥃”, “Your shelf missed you — peek?”), a question inside every
body, single playful CTAs (“Peek at my picks”, “Log tonight’s dram”),
in EN + ES, across the weekly digest, re-engagement/onboarding and
notification streams. Scripts run from `main` in Actions, so this takes
effect on the next scheduled sends after push.

Pending your environment:
- ~~Apply migrations~~ Done 2026-12-22: `20261218_flavor_history_and_engagement.sql`
  and `20261218_public_profile_rpc.sql` are live.
- Resend webhook + one-click unsubscribe need a server runtime, which GitHub
  Pages cannot host. Deploy them as Supabase Edge Functions (or similar), set
  `UNSUBSCRIBE_ENDPOINT` for the sending scripts, and configure the Resend
  webhook there. Until then, footers fall back to the in-app preferences page
  and open/click data is not collected.
- Run `scripts/eval-flavor-profiles.js` once to get the first MAE numbers.
