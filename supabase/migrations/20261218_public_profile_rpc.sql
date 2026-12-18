-- Opt-in public profiles: aggregates only (counts, passport, badges),
-- returned solely when the user enabled public_profile in their metadata.
-- No notes, photos, e-mail addresses or per-bottle rows ever leave here.

create or replace function public.get_public_profile(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb;
  v_result jsonb;
begin
  select raw_user_meta_data into v_meta
  from auth.users
  where id = p_user_id;

  if v_meta is null or coalesce(v_meta->>'public_profile', 'false') <> 'true' then
    return null;
  end if;

  select jsonb_build_object(
    'journal_count', (select count(*) from public.whiskies w
      where w.user_id = p_user_id and coalesce(w.list, 'journal') = 'journal'),
    'wishlist_count', (select count(*) from public.whiskies w
      where w.user_id = p_user_id and w.list = 'wishlist'),
    'dram_count', (select count(*) from public.dram_logs l
      where l.user_id = p_user_id),
    'country_count', (select count(distinct w.origin) from public.whiskies w
      where w.user_id = p_user_id and coalesce(w.list, 'journal') = 'journal' and w.origin is not null),
    'passport', coalesce((
      select jsonb_agg(row_to_json(t) order by t.count desc)
      from (
        select w.origin as country, count(*) as count
        from public.whiskies w
        where w.user_id = p_user_id and coalesce(w.list, 'journal') = 'journal' and w.origin is not null
        group by w.origin
        order by count desc
        limit 12
      ) t
    ), '[]'::jsonb),
    'badges', coalesce((
      select jsonb_agg(ub.badge_id) from public.user_badges ub where ub.user_id = p_user_id
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

grant execute on function public.get_public_profile(uuid) to anon, authenticated;
