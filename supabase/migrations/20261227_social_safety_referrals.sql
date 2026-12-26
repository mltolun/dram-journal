-- Display names (M6), block/report (S3) and referral notices (S2).

-- ── Display names, only for people you already have a follow link with ──────
create or replace function public.get_display_names(p_ids uuid[])
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(u.id, nullif(trim(substring(u.raw_user_meta_data->>'display_name' from 1 for 40)), '')), '{}'::jsonb)
  from auth.users u
  where u.id = any(p_ids)
    and exists (select 1 from public.subscriptions s
      where (s.follower_id = auth.uid() and s.following_id = u.id)
         or (s.following_id = auth.uid() and s.follower_id = u.id));
$$;
revoke all on function public.get_display_names(uuid[]) from public, anon;
grant execute on function public.get_display_names(uuid[]) to authenticated;

-- ── Block / report ──────────────────────────────────────────────────────────
create table if not exists public.blocked_users (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
alter table public.blocked_users enable row level security;
drop policy if exists blocked_users_own on public.blocked_users;
create policy blocked_users_own on public.blocked_users
  for all using (auth.uid() = blocker_id) with check (auth.uid() = blocker_id);

create table if not exists public.message_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reported_id uuid not null,
  message_id text not null,
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.message_reports enable row level security;
drop policy if exists message_reports_insert on public.message_reports;
create policy message_reports_insert on public.message_reports
  for insert with check (auth.uid() = reporter_id);

-- Blocked senders cannot message or re-follow; messages are rate limited.
create or replace function public.guard_blocked_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if exists (select 1 from public.blocked_users b
             where b.blocker_id = new.recipient_id and b.blocked_id = auth.uid()) then
    raise exception 'recipient unavailable' using errcode = '42501';
  end if;
  if (select count(*) from public.direct_messages m
      where m.sender_id = auth.uid() and m.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'message rate limit reached' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists trig_guard_blocked_message on public.direct_messages;
create trigger trig_guard_blocked_message before insert on public.direct_messages
  for each row execute function public.guard_blocked_message();

create or replace function public.guard_blocked_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.blocked_users b
             where b.blocker_id = new.following_id and b.blocked_id = new.follower_id) then
    raise exception 'recipient unavailable' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists trig_guard_blocked_follow on public.subscriptions;
create trigger trig_guard_blocked_follow before insert on public.subscriptions
  for each row execute function public.guard_blocked_follow();

-- ── Referrals: a new account that imports a shared dram ─────────────────────
create table if not exists public.referrals (
  referred_id uuid primary key references auth.users(id) on delete cascade,
  referrer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.referrals enable row level security;
drop policy if exists referrals_select_own on public.referrals;
create policy referrals_select_own on public.referrals
  for select using (auth.uid() = referrer_id);

create or replace function public.record_referral(p_share_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  owner_id uuid;
  inserted int;
begin
  if uid is null or not exists (select 1 from auth.users u
      where u.id = uid and u.created_at > now() - interval '7 days') then return; end if;
  execute format('select (payload::jsonb->>''user_id'')::uuid from public.shared_whiskies where share_id = %L', p_share_id)
    into owner_id;
  if owner_id is null or owner_id = uid or not exists (select 1 from auth.users where id = owner_id) then return; end if;
  insert into public.referrals (referred_id, referrer_id) values (uid, owner_id) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return; end if;
  -- Lets this one insert past guard_notifications (clients cannot set it).
  perform set_config('app.trusted_notify', '1', true);
  insert into public.notifications (user_id, type, payload) values (owner_id, 'system', '{"kind":"referral"}');
  perform set_config('app.trusted_notify', '', true);
end; $$;
revoke all on function public.record_referral(text) from public, anon;
grant execute on function public.record_referral(text) to authenticated;
