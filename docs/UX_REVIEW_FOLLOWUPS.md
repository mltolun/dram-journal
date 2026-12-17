# UX / speed / engagement review: what shipped and what is still manual

Code changes from the November 2026 review are in the repo. Three things need
access this repo does not have.

## 1. Apply the dram-log backfill (Supabase)

`supabase/migrations/20261127_backfill_unrated_dram_logs.sql`

Journal entries saved without a rating never got their first dram log (the
client sent `rating = 0`, which the 1–5 check rejects). The client now sends
`NULL`. The migration recreates the missing logs and is safe to run twice.
To see how many entries are affected before running it:

```sql
SELECT count(*) FROM public.whiskies w
WHERE w.list = 'journal'
  AND NOT EXISTS (SELECT 1 FROM public.dram_logs d WHERE d.whisky_id = w.id);
```

## 2. Finish the Cloudflare Pages move (`CLOUDFLARE_MIGRATION.md`)

Still on GitHub Pages, which means:

* `/app`, `/share/<id>`, `/wishlist/<id>` and `/reset` answer with HTTP 404
  (the page still renders). Link-preview bots usually show nothing for a 404,
  and the per-share previews in `functions/` do not run.
* Fingerprinted assets are served with `max-age=600` instead of a year.

## 3. Check the confirmation-link redirect (Supabase dashboard)

Sign-up now asks Supabase to return users to `https://dramjournal.online/app`.
That only takes effect if **Authentication → URL Configuration → Redirect URLs**
contains `https://dramjournal.online/**` (it is in `supabase/config.toml`, but
the dashboard is the source of truth). If it is missing, users land on `/` as
before and are then redirected into the app.

## How e-mail preferences work

* App: avatar menu → **Email preferences** (or `/app?open=email-settings`,
  which every e-mail footer links to). Stored in the auth user's
  `user_metadata.email_prefs = { weekly, reminders, activity }`; a missing key
  means "on". No schema change.
* Scripts: `scripts/lib/email-prefs.js` (`wantsEmail`, `appLink`).
  `weekly` → Monday update, `reminders` → re-engagement and onboarding,
  `activity` → follow requests, shared drams, badges, feature-request replies.
* This is a signed-in preference page, not a one-click unsubscribe. A true
  one-click link (and a `List-Unsubscribe` header) needs a small public
  endpoint, e.g. a Supabase edge function that verifies a signed token.

## E-mail deep links

`/app?open=<target>` — targets are defined in `DEEP_LINKS` in
`src/views/AppView.vue`: `inbox`, `stats`, `friends`, `feedback`, `add`,
`scan`, `wishlist`, `feed`, `email-settings`. A test
(`src/tests/ux-review.test.js`) fails if a script links to an unknown target.

## Not done

| Item | Why |
|---|---|
| "See a real entry" link on the landing page | Needs a real share id of yours; add it to the hero once step 2 is done so the link previews properly. |
| Shortening the landing page / one theme through sign-up | Design decisions; left as they are. |
| "Finish" tasting field | Needs a new column; the landing copy no longer promises it. |
| Unread marker on the Feed tab | Needs last-seen tracking. |
