-- Engagement review (docs/ENGAGEMENT_REVIEW.md):
--  * catalogue flavour-profile history + model stamp
--  * recommendation impressions (shown/added/dismissed feedback loop)
--  * e-mail event log (Resend webhooks) + editorial catalogue match

alter table public.catalogue
  add column if not exists flavor_history jsonb,
  add column if not exists flavor_model text;

create table if not exists public.rec_impressions (
  id bigserial primary key,
  user_id uuid not null,
  catalogue_id bigint,
  whisky_name text,
  action text not null default 'shown'
    check (action in ('shown', 'added', 'dismissed_owned', 'dismissed_taste', 'dismissed_price', 'dismissed_other')),
  created_at timestamptz not null default now()
);
create index if not exists rec_impressions_user_created_idx
  on public.rec_impressions (user_id, created_at desc);

alter table public.rec_impressions enable row level security;
drop policy if exists rec_impressions_insert_own on public.rec_impressions;
create policy rec_impressions_insert_own on public.rec_impressions
  for insert with check (auth.uid() = user_id);
drop policy if exists rec_impressions_select_own on public.rec_impressions;
create policy rec_impressions_select_own on public.rec_impressions
  for select using (auth.uid() = user_id);
drop policy if exists rec_impressions_update_own on public.rec_impressions;
create policy rec_impressions_update_own on public.rec_impressions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.email_events (
  id bigserial primary key,
  email text not null,
  user_id uuid,
  kind text not null default 'sent',
  event text not null,
  created_at timestamptz not null default now()
);
create index if not exists email_events_email_created_idx
  on public.email_events (email, created_at desc);
alter table public.email_events enable row level security;
-- No client policies: only service-role writers (scripts, webhook) touch this.

alter table public.editorial_feed
  add column if not exists catalogue_distillery text;
