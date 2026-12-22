# Engagement Review — In-app Alerts, Messages, E-mail & Notifications

Scope: the end-to-end engagement machinery of the web app as it exists in the
repo today: in-app alerts (toasts, badge celebrations, inbox badges, progress
strip), messages (shared drams, follow requests, feature updates), e-mail
streams (weekly digest, activity notifications, re-engagement/onboarding) and
out-of-app notifications.

Method: read the surfaces and their plumbing end to end
(`src/composables/useToast.js`, `useBadgeToast.js`, `useMessages.js`,
`useSubscriptions.js`, `useBadges.js`, `src/components/InboxPanel.vue`,
`AppHeader.vue`, `ProgressStrip.vue`, `EmailPrefsPanel.vue`,
`src/lib/emailPrefs.js`, `src/lib/analytics.js`,
`scripts/process-notifications.js`, `process-reengagement.js`,
`send-reengagement-email.js`, `generate-recommendations.js`,
`send-recommendations-email.js`, `scripts/lib/email-prefs.js`, and the
GitHub Actions schedules).

Companion: `docs/ENGAGEMENT_REVIEW.md` covers recommendations, flavour
profiles, gamification and news. This review does **not** re-litigate those;
it concentrates on the notification/engagement layer and how the pieces work
together as a lifecycle.

Severity: 🔴 correctness/trust or dead loop · 🟠 major engagement gap ·
🟡 polish.

---

## 0. TL;DR scorecard

| Dimension | Today | Verdict |
|---|---|---|
| Channel mix (in-app / push / e-mail) | In-app + e-mail only; no push, no PWA | 🟠 |
| In-app notification layer | Fragmented badges, no notification centre, no realtime | 🟠 |
| Messages / social loop | One-way shares; no reply, no acknowledgment, no sender feedback | 🟠 |
| E-mail craft, i18n, compliance | 3 thoughtful streams, EN/ES, deep links, RFC 8058 one-click | 🟢 |
| Timing & context | Fixed UTC windows; "local Monday" ≠ local morning; no quiet hours | 🟠 |
| Preferences & consent | 3 coarse buckets, defaults on, login-gated prefs page | 🟠 |
| Frequency / fatigue | Strong per-stream caps; cross-stream budget not actually enforced | 🟡 |
| Measurement | Events are stored but never consumed; no attribution, no experiments | 🔴 |
| Activation | Excellent empty states; no D0 welcome, no in-app checklist | 🟡 |
| Habit loop | Streak + badge strip exist; no push cue, no freeze, no recovery path | 🟡 |

The architecture is well above hobby grade. The gap is no longer "send more
things" — it is **channel mix, feedback loops, and measurement**: the app has
good senders and almost no way to hear back, and its only out-of-app channel
is e-mail.

---

## 1. End-to-end map today

Every trigger, and what actually happens:

| Trigger | In-app moment | E-mail | Latency | Action measured? |
|---|---|---|---|---|
| Someone requests to follow you | Inbox card + count in header/avatar/sidebar | `follow_request` (activity) | ≤ 8 h (3×/day cron) | Accept/decline in inbox; e-mail clicks not tracked |
| Follow accepted | Sidebar/friends list updates silently | `follow_accepted` to requester | ≤ 8 h | No |
| Friend shares a dram | Inbox card + count | `direct_message` (activity) | ≤ 8 h | Recipient can add to wishlist; sender gets nothing |
| Badge unlocked | 4 s celebration toast (non-interactive) + progress bar | `badge_earned` (activity) | ≤ 8 h | No |
| Feature request update | Inbox card (from the team) | Feature status mail | ≤ 8 h | No |
| Weekly picks + friend activity | Recommendations panel in Wishlist tab | Weekly digest | Mon, 07:00 UTC gate | `rec_impressions` in-app; e-mail none |
| Streak about to break | Progress strip turns neutral | Streak warning (Thu–Sun) | Daily 00:00 UTC run | No |
| Close to a badge | Sidebar/strip progress | Badge proximity | Daily, preferred day | No |
| Lapsed / churned | Nothing | Social recap / final nudge | Daily, capped | Sunset by send count, not opens |
| Never logged in | Empty state with 3 CTAs | Onboarding drip after 48 h | Weekly-ish drip | No |

Observations:

- **In-app is the richest surface but the thinnest notification layer.** There
  is no single place that says "what happened while you were away". The header
  count is unread messages + follow requests only; badges, accepted follows,
  quest progress and re-engagement state live elsewhere or nowhere.
- **E-mail carries the load for everything out-of-app**, including time-
  sensitive social moments it is bad at (a shared dram).
- **Almost nothing closes the loop back to the person who acted.** Sending a
  dram, following someone, or earning a badge produces no in-app consequence
  beyond a transient toast or a silent list update.

---

## 2. In-app alerts

### How it works today

- `useToast`: one global message toast (2.4 s, replaced by the next message
  even if it is still showing) and an independent stack of action toasts
  (max 3 kept, 7 s, optional action). Only journal delete uses the action
  variant ("Moved to trash — Undo").
- `useBadgeToast`: queued celebration cards, 4 s each, top-centre,
  `role="status" aria-live="polite"`, `pointer-events: none`.
- Header chrome: inbox count appears on the inbox icon **and** the avatar;
  pending follow requests also appear in the sidebar friends row and the
  mobile "More" tab. Four counters, two different definitions.
- `ProgressStrip` (phones) and the sidebar (desktop) show streak + next badge.
- Inbox is refreshed by `setInterval(loadInbox, 120 000)` and on tab
  visibility change. No realtime.
- No in-app onboarding tour, checklist or "what changed since last visit".

### What's wrong

- 🟠 **No notification centre.** The inbox is a message list, not a
  notifications surface. Badge unlocks, accepted follows, feature updates and
  weekly picks never appear in one unread stream. A user who closes the tab
  loses the badge moment forever (it is only recoverable in Stats).
- 🟠 **No realtime.** Two-minute polling while the app is open means the
  header badge can be stale at the exact moment a friend shares a dram.
  Supabase Realtime is already in the stack and could push inbox, follow
  requests and feed.
- 🟠 **The badge celebration is a dead end.** It cannot be clicked
  (`pointer-events: none`), has no CTA, and is followed hours later by a
  redundant e-mail about the same badge. Celebration should route somewhere
  (badge card, share, next badge) and the e-mail should not repeat it.
- 🟡 **Plain toast is single-slot.** Two quick actions show only the second
  message; the first is lost. Errors ("⚠ action failed") are the most likely
  to be missed. Queue them like the action toasts.
- 🟡 **Count duplication with inconsistent meaning.** The inbox icon/avatar
  count = unread DMs + pending follows; the sidebar friends count = pending
  follows only. Users cannot learn what a badge number means.
- 🟡 **No unread affordance outside the app frame.** No `document.title`
  indicator, favicon dot or desktop notification when the tab is in the
  background.
- 🟡 **Streak urgency is only a colour change.** "Due" does not offer an
  action ("log a dram to keep it") or a shortcut into the add flow.

### Target design

1. **One notification centre** (bell in the header, replacing the second
   counter) backed by a single `notifications` table:
   `user_id, type, actor_id, object_type/object_id, payload, read_at, created_at`.
   Types: `follow_request`, `follow_accepted`, `message`, `badge`, `quest`,
   `recommendation`, `system`, `feature_update`. Group by day, mark read on
   open (not on expand), "mark all", deep link per row.
2. **Realtime subscription** to that table + `direct_messages` when signed in;
   keep polling only as fallback.
3. **Make celebrations actionable:** badge toast becomes a button ("View
   badge", 8 s) with the same card in the centre; remove the badge e-mail or
   fold it into the weekly digest.
4. **Toast queue for plain messages**, and never silently drop an error.
5. **Tab-title unread indicator** (`(1) The Dram Journal`) as a cheap desktop
   cue.
6. **Progress strip CTA when the streak is due** → opens the add-dram flow
   prefilled.

Market pattern: products with strong retention treat the notification centre
as the source of truth and toasts as its ephemeral echo (Slack, Linear,
GitHub, Instagram). Here the toast is the only source of truth for badges.

---

## 3. Messages

### How it works today

- A "message" is a one-way shared-dram card: whisky payload, flavour bars,
  optional sender note, plus a "Save to wishlist" button. Feature-request
  status updates from the team arrive in the same inbox and table.
- Follow requests are interleaved in the inbox with accept/decline.
- Read state is set on expand; "mark all read" and delete exist. Sent items
  are viewable and deletable.
- A DM queues `pending_notifications` for the e-mail cron.

### What's wrong

- 🟠 **The conversation cannot continue.** No reply, no reaction, no thread.
  The recipient can save or delete; that is the whole vocabulary. The social
  loop terminates at the sender.
- 🟠 **The sender never learns what happened.** No "María saved your dram",
  no read receipt, no thanks. Sending a bottle feels like shouting into a
  void, which suppresses the next share.
- 🟠 **Follow acceptance has no in-app consequence for the requester** beyond
  the sidebar list refreshing. No notification, no "you now follow X" moment.
- 🟡 **Identity is the e-mail address.** Inbox rows and e-mails show
  `sender_email`; the feed derives a display name from it. This is awkward
  socially and leaks addresses between users. A handle/display name is the
  norm for consumer apps.
- 🟡 **Feature updates share the DM space.** "Your request shipped" and
  "a friend shared a dram" are different kinds of message with the same visual
  weight; a separate "Updates from the team" segment would clarify.
- 🟡 **No safety tools in the inbox** (block, report). For any messaging
  surface that is table stakes, and its absence caps who will accept follows.
- 🟡 **No pagination**; the whole inbox and sent list load every time.

### Target design

1. **Make the share two-way:** a lightweight reply (preset reactions
   "Sláinte 🥃 / adding it to my list / not for me" + free text) that creates a
   notification and e-mail back to the sender. This single change turns the
   share feature into a conversation loop.
2. **Notify the sender on save**: "Your dram landed on María's wishlist" →
   centre + (optionally) e-mail. Positive feedback is the cheapest retention
   lever you have.
3. **Unify per person**: one thread per counterpart (shared drams, replies,
   follow events) instead of a flat chronological list.
4. **Display names/handles** in the app and in e-mails; stop exposing raw
   addresses.
5. **Block/report**, rate limits, and a separate team-updates tab.

Market pattern: Untappd cheers/comments, Strava kudos/comments, Duolingo
friend interactions. The bottle share is the hook; the reply is the habit.

---

## 4. E-mail

### How it works today (strengths first)

Three streams, all Resend, all from GitHub Actions:

- **Weekly digest** (Mon, gated per user to local Monday via stored timezone;
  ISO-week dedupe; `weekly` pref): 3 personalised picks + up to 20 friend
  activity items, EN/ES, deep link to Wishlist.
- **Activity notifications** (3×/day): follow request, follow accepted,
  shared dram, badge earned, feature request status. EN/ES, deep links via
  `/app?open=…`, `activity` pref.
- **Re-engagement** (daily): RFM-ish segments, streak warning Thu–Sun, badge
  proximity, lapsed social recap, final nudge, onboarding drip for zero-entry
  users (48 h delay, stages 0–2), preferred day-of-week, 7-day per-stream cap,
  sunset after 3, atomic claim RPC, one non-urgent mail/day budget.

All streams link to the preferences page in the footer; when
`UNSUBSCRIBE_ENDPOINT` is configured they also send `List-Unsubscribe` +
`List-Unsubscribe-Post` (RFC 8058) with a signed no-login token. A Resend
webhook (needs a server runtime) records delivered/opened/clicked/bounced/
complained into `email_events`. This is genuinely good.

### What's wrong

- 🔴 **Events are recorded, never consumed.** `email_events` receives
  opens/clicks/bounces, but no sender reads them: segmentation and sunset
  still use a sent counter, no subject is A/B-tested, no holdout exists, and
  there is no link between an e-mail click and an action in the app. You
  cannot currently answer "did Monday's mail cause a single dram entry?".
- 🔴 **No suppression on bounce/complaint.** Resend reports them into
  `email_events`, yet the next run still sends to the same address (only
  preferences stop mail). Complaint rates are how a domain dies; this is a
  deliverability bug, not a nicety.
- 🟠 **E-mail is doing push's job.** DMs, follows and badges are time-
  sensitive, but they wait for a 3×/day cron; a badge e-mail arrives up to
  8 h after the in-app celebration and reads as old news. Best practice is
  immediate (or in-app only) for social moments, batched for the rest.
- 🟠 **Preferences don't match what is sent.** The UI says Activity includes
  "badges", and badges are indeed gated on `activity` in
  `process-notifications.js` — but `recordSend` logs badge mails as
  `reminders`. Users cannot say "DMs yes, badge mails no". Defaults are
  "missing = on", including marketing-style re-engagement, and the footer
  links to a login-gated preferences page instead of the signed one-click
  endpoint that already exists.
- 🟠 **Cross-stream budget is not actually enforced.** Only
  `process-reengagement.js` checks `sentToday`; the notifications stream
  (3×/day) and the weekly digest do not. The code comment says "weekly wins",
  but the weekly script never checks whether re-engagement already mailed
  that day (re-engagement runs at 00:00 UTC, before the 07:00 weekly). A user
  can receive weekly + badge + DM + streak mail on the same day.
- 🟠 **Timing is UTC-shaped, not local-morning.** The weekly gate tests the
  *weekday* at 07:00 UTC: for America/New_York that is 02:00 Monday; for
  America/Los_Angeles 07:00 UTC is still Sunday, so the mail fires on Tuesday
  07:00 UTC = Monday 23:00 local. The activity cron at 10/15/20 UTC lands at
  night in Oceania and early morning in Asia. Re-engagement runs at 00:00 UTC.
  No quiet hours anywhere.
- 🟠 **No D0 welcome / activation sequence.** Zero-entry users are first
  mailed 48 h after signup; users who log once get no D2/D7 follow-up. The
  drip is a re-engagement counter with a 7-day cap, not a lifecycle.
- 🟡 **Event-per-email noise.** Each badge, follow and DM is a separate
  e-mail. High-value events (a friend's DM) should be immediate; low-value
  ones should coalesce into a daily or weekly digest.
- 🟡 **Templates are three 400–650-line string builders**, EN/ES duplicated
  per script. Copy drift is inevitable (the voice pass already touched three
  files), and there is no shared header/card/footer.
- 🟡 **No click attribution.** Links carry only `?open=`; there is no signed
  token or UTM-style parameter that lets the app record "arrived from the
  weekly e-mail".
- 🟡 **Webhook robustness:** `user_id` is always `null` (lookup is a stub),
  `kind` falls back to the subject when tags are missing, and there is no
  idempotency key, so Resend retries can duplicate events.
- 🟡 **Domain authentication (SPF/DKIM/DMARC) cannot be verified from the
  code**; it must be checked in Resend/DNS before volume grows.

### Target design

1. **Close the measurement loop first, before adding mail.**
   - Resolve `user_id` by e-mail in the webhook; dedupe on Resend event id.
   - Suppress `bounced`/`complained` addresses in every sender.
   - Append a signed attribution token to every link; the app records
     `email_click` → `session` → core action (log dram, wishlist add, accept
     follow) within 7 days.
   - Dashboard per stream: sent → delivered → opened → clicked → action.
2. **One global send policy** shared by all scripts: priority order
   (transactional DM/follow > weekly > streak warning > badge > winback),
   max one non-transactional mail/day, quiet hours 21:00–08:00 local, and a
   local-morning send window (not just "local Monday").
3. **Push first for social; mail for depth.** DMs/follows → push (see §5)
   plus in-app; e-mail only if unread after 1 h or as part of the weekly
   digest. Badges → in-app only or weekly roundup.
4. **A real preference centre**: per-topic × per-channel (in-app, push,
   weekly, activity, reminders), explicit at signup, footer one-click
   unsubscribe that works without login, and a "pause all for 30 days".
5. **Lifecycle sequence, gated on state**: D0 welcome ("here is your first
   30 seconds"), D2 (if still empty: scan demo / import), D7 (if one entry:
   rate it / share it), then the weekly digest takes over. Reuse the same
   content blocks for an in-app checklist.
6. **Consolidate templates** into one builder with header/card/footer and
   locale dictionaries.
7. **Subject-line experiments** on the weekly digest (named bottle vs friend
   names vs question) with a 5–10 % holdout to measure incrementality.

---

## 5. Notifications (out-of-app)

### What exists

E-mail only. There is **no service worker, no PWA manifest, no Web Push, no
browser `Notification` usage** anywhere in `src/`, `public/` or `functions/`.
For a daily-habit app whose core loop is "log a dram", the only background cue
is an e-mail that may arrive hours later.

### What's wrong

- 🟠 **No push channel or installable app.** Web push (with VAPID) is the
  standard second channel for web products, and on iOS it works for installed
  PWAs. Without it, streak warnings, shared drams and follow requests cannot
  interrupt at the right moment.
- 🟠 **No permission strategy.** Nothing primes a user before asking; when
  push is added it should be requested after the first value moment (first
  dram saved), with a clear "why" and per-topic choice, never on page load.
- 🟡 **No background presence at all**: no tab-title indicator, no desktop
  notification, no "open drams" queue while offline.

### Target design

1. Add `manifest.webmanifest` + a service worker (cache shell, offline read)
   and an install prompt after the second session.
2. Web push with topics: `social` (DM, follow request/accepted), `habit`
   (streak at risk, weekly picks), `milestones` (badge, quest). Default: ask
   after first saved dram; social on, habit on, milestones off in-app.
3. One server-side `notifications` table fans out to channels (in-app always;
   push if subscribed; e-mail per preference), so channel choice is one
   decision, not four scripts.
4. Deep link every push to the object (`/app?open=inbox`, specific message,
   badge card), never to the home screen.

---

## 6. Cross-cutting: timing, frequency, fatigue

What is already good: per-stream caps, sunset after 3, preferred day-of-week,
skip-active-users in re-engagement, atomic send claim, ISO-week dedupe.

What is missing:

- **One global frequency budget actually enforced by every stream** (today
  only re-engagement checks it).
- **Quiet hours and local send windows.**
- **Priority tiers** so a badge never displaces a friend's DM.
- **Pause / snooze / "fewer emails"** controls.
- **Per-type caps** inside the activity stream (a badge-heavy week can send
  several mails).
- **Bounce/complaint suppression.**
- **A single send log** (`notification_log`) that every channel writes to, so
  the next decision can see everything the user received.

The principle from mature notification systems: a notification is a promise
that something the user cares about happened. If a channel cannot keep that
promise, it should batch or stay silent.

---

## 7. Measurement

Today: `track()` queues named app events locally and beacons them only if
`VITE_ANALYTICS_ENDPOINT` is set (no endpoint configured in the repo). Events
cover saves, scans, shares, imports, auth, landing. Email events live in a
separate server table. Nothing joins them.

Recommended minimum funnel, per channel:

```
trigger → notification shown/queued → delivered → opened → clicked
        → session → core action (log dram | wishlist add | accept follow | share)
        → 7-day return
```

Instrumentation to add:

- `notification_shown` / `notification_opened` / `notification_dismissed`
  with type (in-app centre, toast, push).
- `inbox_opened`, `badge_toast_clicked`, `email_click` with a stream id.
- Signed attribution parameter on every e-mail link; app records it on boot.
- Resolve `user_id` in the webhook; join `email_events` to app events.
- Weekly report: per stream open/click/action, unsubscribes, complaints,
  notifications per active user, unread age, badge-toast dismissal.
- Holdout: 5–10 % of eligible users get no weekly digest for a month to
  measure the incrementality of the only content mail.

North-star candidates: weekly logging retention (users who log a dram in a
week), activation (first entry within 24 h), and share→reply→return rate.

---

## 8. Activation & habit loop (adoption lens)

Already strong: empty states offer search/scan/import, the share prompt is
capped at 3, guest wishlists convert on signup, the FAB remembers the last add
path, catalogue search is the default add flow, and the app is bilingual.

Missing pieces of the habit loop:

- **Cue:** weak without push; the streak strip is passive.
- **Routine:** good (catalogue add, scan, quick log).
- **Reward:** badge toast + stats, but socially invisible (no public profile
  by default, no reactions from others).
- **Investment:** wishlist and passport grow, but nothing reminds the user of
  what they have built at the moment they return.

Recommendations:

1. **A single "next best action" card per session** instead of competing
   nudges: keep streak → log a dram; one entry unrated → rate it; wishlist
   item on shelf → move it; pending follow → accept. Compute it once, show it
   once, dismiss for the session.
2. **A first-run checklist** (3 steps: add a dram, rate it, share or wishlist)
   mirroring the D0/D2/D7 e-mails.
3. **Streak freeze** earned at milestones + a "log from your wishlist to keep
   it" bridge (loss aversion with an easy recovery path, the Duolingo
   pattern).
4. **Surface the monthly quest** in the strip/notification centre, not only
   in Stats.
5. **Positive social feedback**: notify authors when their shared dram is
   saved, and later when it is liked/commented.
6. **Referral loop**: shared wishlists already exist as public pages; add
   "your friend joined from your link" as a notification and a badge.

---

## 9. Prioritised roadmap

| # | Change | Why | Impact | Effort |
|---|---|---|---|---|
| 1 | Push + PWA manifest + service worker + permission priming | Only background channel is e-mail | 🟠 adoption | M |
| 2 | Unified in-app notification centre + realtime | In-app is richest surface, thinnest layer | 🟠 retention | M |
| 3 | Consume `email_events`: user_id resolution, suppression, attribution token, dashboards | Events exist but teach nothing; bounces still mailed | 🔴 learning/deliverability | M |
| 4 | Preference model: per-topic × per-channel, no-login footer unsubscribe, pause | Current buckets don't match streams; defaults on | 🟠 trust | S–M |
| 5 | One global send policy (priority, 1/day, quiet hours, local windows) across all scripts | Budget only enforced in one stream | 🟠 fatigue | S–M |
| 6 | Two-way shared drams (reply/reaction) + notify sender on save | Social loop dead-ends | 🟠 virality | M |
| 7 | Immediate (or in-app-only) DMs/follows; drop or digest badge mail | Hours-late social mail | 🟠 relevance | S |
| 8 | D0/D2/D7 activation sequence + in-app checklist | Activation is the highest-leverage mail | 🟠 adoption | S |
| 9 | Streak freeze + due-streak CTA in the strip | Only habit mechanic is unforgiving | 🟡 retention | S |
| 10 | Subject-line A/B + weekly holdout | Can't prove weekly mail works | 🟡 learning | S |
| 11 | Consolidate e-mail templates into one builder | Copy drift across 3 scripts × 2 locales | 🟡 maintenance | S–M |
| 12 | Display names/handles instead of e-mail identity; block/report | Messaging needs it to scale | 🟡 trust | M |
| 13 | Referral loop from public wishlist/share pages | Existing share surfaces are one hop from growth | 🟡 growth | M |

Ordering rationale: #1–#3 unlock every other improvement (a channel to send
on, a centre to land in, a way to know if anything works). #4–#7 fix the
current loops before adding new ones. #8–#13 compound once the loop is
measurable.

---

## 10. KPIs to adopt

- **Activation:** % of signups with a first entry within 24 h / 7 days.
- **Habit:** % of MAU with a dram logged in the last 7 days; streak
  continuation after a warning; streak-break recovery.
- **Social:** shares per active user; reply rate; saved-share rate; sender
  return after a share.
- **Notification health:** delivered/open/click/action per stream;
  unsubscribe and complaint rate (< 0.1 % target); mails per active user per
  week; unread notifications older than 7 days; badge-toast dismissal.
- **Incrementality:** weekly-digest holdout effect on logging retention.

---

## Implementation status (2026-12-22)

Implemented in code (387 tests green, production build passing):

- **Measurement loop:** Resend webhook now resolves `user_id`, parses tag
  arrays, and dedupes retries by `provider_event_id`; e-mail links carry
  `utm_source=email&utm_campaign=<stream>` and the app records `email_click`
  on arrival; weekly subject-line A/B (`named` vs `question`) and a 5 %
  weekly holdout are assigned by a stable user-id hash and tagged in
  `email_events`.
- **Suppression & deliverability:** every sender skips addresses that have
  bounced or complained; footer links go to the preferences page and become
  signed one-click unsubscribe links when `UNSUBSCRIBE_ENDPOINT` is set.
- **Send policy:** quiet hours (22:00–06:00 local) in the activity,
  re-engagement and weekly streams; weekly mail is gated to local Monday
  **06:00–12:00** and the workflow now runs every 6 h so every timezone hits
  that window; re-engagement yields Mondays to the digest; at most one
  activity mail per address per run; badge e-mails retired (in-app only).
- **Lifecycle:** zero-entry users get D0 → D2 → D7 onboarding driven by
  account age instead of a weekly drip.
- **Preferences:** `activity` split into `social` and `updates`, with legacy
  `activity: false` inherited by both; reminders/weekly unchanged.
- **In-app:** badge toast has a "View badge" CTA (8 s) and writes a
  persistent notification; follow acceptance notifies the requester; the
  inbox has an Updates tab with unread counts; shared drams can be replied
  to (preset or free text), which notifies the sender; a due streak strip
  opens the add flow; the tab title shows unread counts.

Requires your environment:

- Migrations `20261222_notifications.sql` and
  `20261222_email_events_dedupe.sql` are applied (2026-12-22) — no action.
- Hosting for the Resend webhook and one-click unsubscribe: GitHub Pages has
  no server runtime. Deploy them as Supabase Edge Functions (or similar),
  set `UNSUBSCRIBE_ENDPOINT` for the senders and `RESEND_WEBHOOK_SECRET` for
  the webhook, then point Resend at it.
- SPF/DKIM/DMARC for `dramjournal.online` are already published (DMARC is
  `p=none`); adding a `rua=` reporting address is the next step.

Not yet done (larger product bets, unchanged by this pass):

- Web Push + PWA manifest/service worker (no push channel yet).
- Realtime subscriptions (still 2-minute polling).
- Streak freeze, referral loop, handles + block/report in messaging.
- Consolidating the three e-mail template builders.
- A single next-best-action card and surfacing the monthly quest outside
  Stats.
- Toast queueing for plain (non-action) messages.

---

## Appendix A — What the code does, file by file

| Concern | Where |
|---|---|
| Toasts (single + action stack) | `src/composables/useToast.js`, `src/App.vue` |
| Badge celebration queue | `src/composables/useBadgeToast.js`, `src/components/BadgeToast.vue` |
| Inbox/unread/sent | `src/composables/useMessages.js`, `src/components/InboxPanel.vue` |
| Persistent in-app notifications | `src/composables/useNotifications.js`, `supabase/migrations/20261222_notifications.sql` |
| E-mail suppression, send windows, attribution | `scripts/lib/email-prefs.js` |
| E-mail event dedupe | `supabase/migrations/20261222_email_events_dedupe.sql` (webhook needs hosting) |
| Inbox polling + header counts | `src/components/AppHeader.vue` (inbox + notifications every 2 min) |
| Follow requests / activity writes | `src/composables/useSubscriptions.js` |
| Badge unlock → toast + notification | `src/composables/useBadges.js` (`checkBadges`) |
| Streak/next badge strip | `src/components/ProgressStrip.vue`, `src/lib/streak.js` |
| E-mail preferences UI | `src/components/EmailPrefsPanel.vue`, `src/lib/emailPrefs.js` |
| Activity mail sender | `scripts/process-notifications.js` |
| Re-engagement/onboarding sender | `scripts/process-reengagement.js`, `scripts/send-reengagement-email.js` |
| Weekly digest sender | `scripts/generate-recommendations.js`, `scripts/send-recommendations-email.js` |
| Unsubscribe + headers | `scripts/lib/email-prefs.js` (`UNSUBSCRIBE_ENDPOINT` when hosted) |
| App analytics | `src/lib/analytics.js` |
| Schedules | `.github/workflows/{notifications,reengagement,recommendations}.yml` |
