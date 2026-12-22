-- Persistent in-app notifications (docs/NOTIFICATIONS_ENGAGEMENT_REVIEW.md §2).
--
-- The inbox stays the place for things that need an answer (follow requests,
-- shared drams). This table is the "what happened while you were away" stream:
-- badge unlocks and accepted follows survive the 4-second toast.
--
-- Rows are written by the acting user's browser, so a guard trigger validates
-- the relationship instead of trusting the payload:
--   badge            → you may only notify yourself
--   follow_accepted  → the recipient must actually follow the actor
--   system           → service role only (auth.uid() is null)

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('badge', 'follow_accepted', 'system')),
  actor_id uuid,
  actor_email text,
  object_id text,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own on public.notifications
  for select using (auth.uid() = user_id);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own on public.notifications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists notifications_insert_actor on public.notifications;
create policy notifications_insert_actor on public.notifications
  for insert with check (auth.uid() = actor_id);

create or replace function public.guard_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    return new; -- service role / internal
  end if;

  new.actor_id    := uid;
  new.actor_email := lower(auth.jwt() ->> 'email');

  if new.type = 'badge' then
    if new.user_id is distinct from uid then
      raise exception 'badge notifications are self-only' using errcode = '42501';
    end if;
  elsif new.type = 'follow_accepted' then
    if not exists (
      select 1 from public.subscriptions s
      where s.following_id = uid
        and s.follower_id = new.user_id
        and s.status = 'accepted'
    ) then
      raise exception 'no accepted follow relationship' using errcode = '42501';
    end if;
  else
    raise exception 'notification type not allowed from clients' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trig_guard_notifications on public.notifications;
create trigger trig_guard_notifications
  before insert on public.notifications
  for each row execute function public.guard_notifications();
