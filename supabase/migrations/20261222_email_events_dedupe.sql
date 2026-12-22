-- Notification engagement review (docs/NOTIFICATIONS_ENGAGEMENT_REVIEW.md):
--  * Resend webhook retries must not double-count opens/clicks/bounces.
--  * Suppression checks ("has this address bounced or complained?") read
--    email_events by address, already covered by email_events_email_created_idx.
--
-- Written by the Resend webhook handler as `<svix-id>:<event>`; NULL for
-- older rows and for payloads without a Svix id.

alter table public.email_events
  add column if not exists provider_event_id text;

create unique index if not exists email_events_provider_event_id_key
  on public.email_events (provider_event_id)
  where provider_event_id is not null;
