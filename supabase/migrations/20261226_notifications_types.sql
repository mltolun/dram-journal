-- Widen the notifications type constraint.
--
-- The client writes follow_request rows (useSubscriptions.requestFollowById
-- calls notify({ type: 'follow_request', ... })), and the notification
-- centre also models message / recommendation / quest / system rows. The
-- original check only allowed badge / follow_accepted / system.
--
-- The check constraint is dropped and re-created with the full allowed list,
-- and the guard trigger is recreated so it accepts the new types too.

alter table public.notifications
  drop constraint if exists notifications_type_check;

alter table public.notifications
  add constraint notifications_type_check
  check (type in ('badge', 'follow_request', 'follow_accepted', 'message', 'recommendation', 'quest', 'system'));

-- ── guard function ──────────────────────────────────────────────────────────
-- Same rules as before, extended with the new types:
--   badge            → you may only notify yourself
--   follow_accepted  → the recipient must actually follow the actor
--   follow_request   → the recipient must be the pending target of a
--                       subscription started by the actor
--   quest            → self only
--   anything else    → service role only, so users cannot push arbitrary
--                       notifications to each other

create or replace function public.guard_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or current_setting('app.trusted_notify', true) = '1' then
    return new; -- service role / trusted database functions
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
  elsif new.type = 'follow_request' then
    if not exists (
      select 1 from public.subscriptions s
      where s.follower_id = uid
        and s.following_id = new.user_id
        and s.status = 'pending'
    ) then
      raise exception 'no pending follow relationship' using errcode = '42501';
    end if;
  elsif new.type = 'quest' then
    if new.user_id is distinct from uid then
      raise exception 'quest notifications are self-only' using errcode = '42501';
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
