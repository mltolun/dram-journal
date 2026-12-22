-- 20261223_taste_twins.sql
--
-- Taste-twin discovery: opt-in, aggregates-only matching over data the app
-- already stores (ratings, the five flavour attributes, distilleries,
-- origins, wishlists). No other user's journal rows, notes, photos or email
-- addresses ever leave these functions.
--
-- Discovery modes live in auth user_metadata:
--   taste_discovery = 'private' | 'matches' | 'public'
--   display_name    = optional public handle (falls back to a cleaned
--                     email prefix, never the full address)
-- Legacy public_profile=true is treated as 'public' for back-compat.

BEGIN;

-- ── Dismissals (quietly improve future matches) ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.taste_match_dismissals (
  user_id      uuid NOT NULL,
  candidate_id uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, candidate_id)
);
ALTER TABLE public.taste_match_dismissals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.taste_match_dismissals FROM anon, authenticated;
DROP POLICY IF EXISTS taste_dismissals_owner_all ON public.taste_match_dismissals;
CREATE POLICY taste_dismissals_owner_all ON public.taste_match_dismissals
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS whiskies_user_list_catalogue_idx
  ON public.whiskies (user_id, list, catalogue_id);
CREATE INDEX IF NOT EXISTS whiskies_catalogue_list_rating_idx
  ON public.whiskies (catalogue_id, list, rating);

-- ── Helpers ───────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._taste_discovery(p_meta jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_meta ->> 'taste_discovery' IN ('private', 'matches', 'public')
      THEN p_meta ->> 'taste_discovery'
    WHEN COALESCE(p_meta ->> 'public_profile', 'false') = 'true' THEN 'public'
    ELSE 'private'
  END
$$;

CREATE OR REPLACE FUNCTION public._taste_display_name(p_meta jsonb, p_email text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT COALESCE(
    NULLIF(TRIM(SUBSTRING(p_meta ->> 'display_name' FROM 1 FOR 40)), ''),
    NULLIF(initcap(REGEXP_REPLACE(SPLIT_PART(COALESCE(p_email, ''), '@', 1), '[._-]+', ' ', 'g')), '')
  )
$$;

CREATE OR REPLACE FUNCTION public._taste_flavour_profile(p_user uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'dulzor',    COALESCE(ROUND(AVG(w.dulzor)    FILTER (WHERE w.dulzor > 0)::numeric, 2), 0),
    'ahumado',   COALESCE(ROUND(AVG(w.ahumado)   FILTER (WHERE w.ahumado > 0)::numeric, 2), 0),
    'cuerpo',    COALESCE(ROUND(AVG(w.cuerpo)    FILTER (WHERE w.cuerpo > 0)::numeric, 2), 0),
    'frutado',   COALESCE(ROUND(AVG(w.frutado)   FILTER (WHERE w.frutado > 0)::numeric, 2), 0),
    'especiado', COALESCE(ROUND(AVG(w.especiado) FILTER (WHERE w.especiado > 0)::numeric, 2), 0),
    'count', (SELECT COUNT(*) FROM public.whiskies x
               WHERE x.user_id = p_user AND COALESCE(x.list, 'journal') = 'journal'
                 AND x.dulzor > 0 AND x.ahumado > 0 AND x.cuerpo > 0 AND x.frutado > 0 AND x.especiado > 0),
    'scored_count', (SELECT COUNT(*) FROM public.whiskies x
               WHERE x.user_id = p_user AND COALESCE(x.list, 'journal') = 'journal'
                 AND (x.dulzor > 0 OR x.ahumado > 0 OR x.cuerpo > 0 OR x.frutado > 0 OR x.especiado > 0))
  )
  FROM public.whiskies w
  WHERE w.user_id = p_user AND COALESCE(w.list, 'journal') = 'journal'
$$;

-- ── Core match computation for one (me, candidate) pair ───────────────────────
CREATE OR REPLACE FUNCTION public._taste_match(p_me uuid, p_cand uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_meta       jsonb;
  v_email      text;
  v_my_profile jsonb := public._taste_flavour_profile(p_me);
  v_profile    jsonb := public._taste_flavour_profile(p_cand);
  v_common     int := 0;
  v_avg_diff   numeric;
  v_loved      jsonb := '[]'::jsonb;
  v_split      jsonb := '[]'::jsonb;
  v_wishlist_n int := 0;
  v_wishlist   jsonb := '[]'::jsonb;
  v_distilleries jsonb := '[]'::jsonb;
  v_origins    jsonb := '[]'::jsonb;
  v_flavour_score numeric;
  v_rating_score  numeric;
  v_overlap_score numeric;
  v_score      numeric;
  v_kind       text;
  v_dist_sq    numeric;
  v_relationship text := 'none';
BEGIN
  SELECT raw_user_meta_data, email INTO v_meta, v_email FROM auth.users WHERE id = p_cand;
  IF NOT FOUND THEN RETURN NULL; END IF;

  -- Bottles both users rated (same catalogue bottle, or same name+distillery
  -- for manual entries).
  WITH pairs AS (
    SELECT COALESCE(m.name, c.name) AS name, m.rating::numeric AS mr, c.rating::numeric AS cr
    FROM public.whiskies m
    JOIN public.whiskies c
      ON c.user_id = p_cand AND COALESCE(c.list, 'journal') = 'journal' AND c.rating > 0
     AND ((m.catalogue_id IS NOT NULL AND c.catalogue_id = m.catalogue_id)
       OR (m.catalogue_id IS NULL AND c.catalogue_id IS NULL
           AND LOWER(TRIM(m.name)) = LOWER(TRIM(c.name))
           AND LOWER(COALESCE(m.distillery, '')) = LOWER(COALESCE(c.distillery, ''))))
    WHERE m.user_id = p_me AND COALESCE(m.list, 'journal') = 'journal' AND m.rating > 0
  )
  SELECT COUNT(*),
         ROUND(AVG(ABS(mr - cr)), 2),
         COALESCE(jsonb_agg(name ORDER BY name) FILTER (WHERE mr >= 4 AND cr >= 4), '[]'::jsonb),
         COALESCE(jsonb_agg(name ORDER BY name) FILTER (WHERE ABS(mr - cr) >= 3), '[]'::jsonb)
    INTO v_common, v_avg_diff, v_loved, v_split
    FROM pairs;

  -- Shared wishlist bottles.
  WITH pairs AS (
    SELECT COALESCE(m.name, c.name) AS name
    FROM public.whiskies m
    JOIN public.whiskies c
      ON c.user_id = p_cand AND c.list = 'wishlist'
     AND ((m.catalogue_id IS NOT NULL AND c.catalogue_id = m.catalogue_id)
       OR (m.catalogue_id IS NULL AND c.catalogue_id IS NULL
           AND LOWER(TRIM(m.name)) = LOWER(TRIM(c.name))
           AND LOWER(COALESCE(m.distillery, '')) = LOWER(COALESCE(c.distillery, ''))))
    WHERE m.user_id = p_me AND m.list = 'wishlist'
  )
  SELECT COUNT(*), COALESCE(jsonb_agg(DISTINCT name ORDER BY name), '[]'::jsonb)
    INTO v_wishlist_n, v_wishlist FROM pairs;

  SELECT COALESCE(jsonb_agg(d ORDER BY d), '[]'::jsonb) INTO v_distilleries FROM (
    SELECT LOWER(TRIM(distillery)) AS d FROM public.whiskies
     WHERE user_id = p_me AND COALESCE(list, 'journal') = 'journal' AND COALESCE(TRIM(distillery), '') <> ''
    INTERSECT
    SELECT LOWER(TRIM(distillery)) FROM public.whiskies
     WHERE user_id = p_cand AND COALESCE(list, 'journal') = 'journal' AND COALESCE(TRIM(distillery), '') <> ''
  ) s;

  SELECT COALESCE(jsonb_agg(o ORDER BY o), '[]'::jsonb) INTO v_origins FROM (
    SELECT LOWER(TRIM(origin)) AS o FROM public.whiskies
     WHERE user_id = p_me AND COALESCE(list, 'journal') = 'journal' AND COALESCE(TRIM(origin), '') <> ''
    INTERSECT
    SELECT LOWER(TRIM(origin)) FROM public.whiskies
     WHERE user_id = p_cand AND COALESCE(list, 'journal') = 'journal' AND COALESCE(TRIM(origin), '') <> ''
  ) s;

  -- Scores (internal only — the UI shows kind bands, never a false-precision %).
  IF COALESCE((v_my_profile ->> 'scored_count')::int, 0) >= 3
     AND COALESCE((v_profile ->> 'scored_count')::int, 0) >= 3 THEN
    v_dist_sq :=
      POWER((v_my_profile ->> 'dulzor')::numeric    - (v_profile ->> 'dulzor')::numeric, 2) +
      POWER((v_my_profile ->> 'ahumado')::numeric   - (v_profile ->> 'ahumado')::numeric, 2) +
      POWER((v_my_profile ->> 'cuerpo')::numeric    - (v_profile ->> 'cuerpo')::numeric, 2) +
      POWER((v_my_profile ->> 'frutado')::numeric   - (v_profile ->> 'frutado')::numeric, 2) +
      POWER((v_my_profile ->> 'especiado')::numeric - (v_profile ->> 'especiado')::numeric, 2);
    v_flavour_score := GREATEST(0, 100 * (1 - SQRT(v_dist_sq) / 11.18));
  END IF;

  IF v_common > 0 THEN
    v_rating_score := GREATEST(0, 100 - (v_avg_diff / 4.0) * 100);
  END IF;

  v_overlap_score := LEAST(100,
      COALESCE(jsonb_array_length(v_distilleries), 0) * 12
    + COALESCE(jsonb_array_length(v_origins), 0) * 8
    + v_wishlist_n * 18
    + COALESCE(jsonb_array_length(v_loved), 0) * 10);

  v_score := CASE
    WHEN v_rating_score IS NOT NULL AND v_flavour_score IS NOT NULL
      THEN ROUND(v_rating_score * 0.5 + v_flavour_score * 0.3 + v_overlap_score * 0.2)
    WHEN v_rating_score IS NOT NULL
      THEN ROUND(v_rating_score * 0.7 + v_overlap_score * 0.3)
    WHEN v_flavour_score IS NOT NULL
      THEN ROUND(v_flavour_score * 0.7 + v_overlap_score * 0.3)
    ELSE ROUND(v_overlap_score)
  END;

  -- A clear rating disagreement on shared bottles is its own kind of useful.
  IF v_common >= 3 AND v_avg_diff >= 1.8 THEN
    v_kind := 'opposite';
  ELSIF v_score >= 80 AND (v_common >= 3 OR COALESCE((v_profile ->> 'scored_count')::int, 0) >= 5) THEN
    v_kind := 'twin';
  ELSIF v_score >= 60 THEN
    v_kind := 'kindred';
  ELSE
    v_kind := 'explorer';
  END IF;

  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.follower_id = p_me AND s.following_id = p_cand AND s.status = 'accepted') THEN 'accepted'
    WHEN EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.follower_id = p_me AND s.following_id = p_cand AND s.status = 'pending') THEN 'pending_outgoing'
    WHEN EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.follower_id = p_cand AND s.following_id = p_me AND s.status = 'pending') THEN 'pending_incoming'
    WHEN EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.follower_id = p_cand AND s.following_id = p_me AND s.status = 'accepted') THEN 'follower'
    ELSE 'none'
  END INTO v_relationship;

  RETURN jsonb_build_object(
    'user_id', p_cand,
    'display_name', public._taste_display_name(v_meta, v_email),
    'discovery', public._taste_discovery(v_meta),
    'kind', v_kind,
    'score', v_score,
    'relationship', v_relationship,
    'common_rated_count', v_common,
    'avg_rating_diff', v_avg_diff,
    'shared_loved_count', COALESCE(jsonb_array_length(v_loved), 0),
    'shared_loved_names', v_loved,
    'disagreements', v_split,
    'shared_wishlist_count', v_wishlist_n,
    'shared_wishlist_names', v_wishlist,
    'shared_distilleries', v_distilleries,
    'shared_origins', v_origins,
    'flavour_profile', v_profile,
    'my_flavour_profile', v_my_profile,
    'journal_count', (SELECT COUNT(*) FROM public.whiskies w WHERE w.user_id = p_cand AND COALESCE(w.list, 'journal') = 'journal'),
    'dram_count', (SELECT COUNT(*) FROM public.dram_logs l WHERE l.user_id = p_cand),
    'wishlist_count', (SELECT COUNT(*) FROM public.whiskies w WHERE w.user_id = p_cand AND w.list = 'wishlist'),
    'passport', COALESCE((
      SELECT jsonb_agg(row_to_json(t) ORDER BY t.count DESC) FROM (
        SELECT w.origin AS country, COUNT(*) AS count FROM public.whiskies w
         WHERE w.user_id = p_cand AND COALESCE(w.list, 'journal') = 'journal' AND COALESCE(TRIM(w.origin), '') <> ''
         GROUP BY w.origin ORDER BY COUNT(*) DESC LIMIT 8
      ) t), '[]'::jsonb),
    'top_distilleries', COALESCE((
      SELECT jsonb_agg(row_to_json(t) ORDER BY t.count DESC) FROM (
        SELECT w.distillery AS distillery, COUNT(*) AS count FROM public.whiskies w
         WHERE w.user_id = p_cand AND COALESCE(w.list, 'journal') = 'journal' AND COALESCE(TRIM(w.distillery), '') <> ''
         GROUP BY w.distillery ORDER BY COUNT(*) DESC LIMIT 6
      ) t), '[]'::jsonb),
    'badges', COALESCE((SELECT jsonb_agg(ub.badge_id) FROM public.user_badges ub WHERE ub.user_id = p_cand), '[]'::jsonb),
    'recent_activity', COALESCE((
      SELECT jsonb_agg(row_to_json(t) ORDER BY t.tasted_at DESC) FROM (
        SELECT l.whisky_name, l.rating, l.tasted_at FROM public.dram_logs l
         WHERE l.user_id = p_cand ORDER BY l.tasted_at DESC LIMIT 3
      ) t), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public._taste_discovery(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._taste_display_name(jsonb, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._taste_flavour_profile(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._taste_match(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ── Discoverable matches for the signed-in user ───────────────────────────────
CREATE OR REPLACE FUNCTION public.get_taste_matches(p_limit int DEFAULT 12, p_mode text DEFAULT 'close')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_me uuid := auth.uid();
  v_meta jsonb;
  v_limit int := LEAST(GREATEST(COALESCE(p_limit, 12), 1), 25);
BEGIN
  IF v_me IS NULL THEN RETURN '[]'::jsonb; END IF;
  SELECT raw_user_meta_data INTO v_meta FROM auth.users WHERE id = v_me;
  IF public._taste_discovery(v_meta) = 'private' THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(m ORDER BY rn)
    FROM (
      SELECT m, ROW_NUMBER() OVER (ORDER BY
        CASE WHEN COALESCE(p_mode, 'close') = 'opposite'
          THEN (m ->> 'avg_rating_diff')::numeric END DESC NULLS LAST,
        CASE WHEN COALESCE(p_mode, 'close') = 'opposite'
          THEN (m ->> 'score')::numeric END ASC NULLS LAST,
        (m ->> 'score')::numeric DESC NULLS LAST,
        (m ->> 'common_rated_count')::int DESC) AS rn
      FROM (
        SELECT public._taste_match(v_me, u.id) AS m
        FROM auth.users u
        WHERE u.id <> v_me
          AND public._taste_discovery(u.raw_user_meta_data) IN ('matches', 'public')
          AND NOT EXISTS (SELECT 1 FROM public.taste_match_dismissals d
                           WHERE d.user_id = v_me AND d.candidate_id = u.id)
      ) ranked
      WHERE m IS NOT NULL
        AND (
          (COALESCE(p_mode, 'close') = 'opposite'
            AND (m ->> 'common_rated_count')::int >= 3
            AND COALESCE((m ->> 'avg_rating_diff')::numeric, 0) >= 1.8)
          OR
          (COALESCE(p_mode, 'close') <> 'opposite' AND (
            (m ->> 'common_rated_count')::int >= 2
            OR ((m ->> 'common_rated_count')::int >= 1 AND (m ->> 'shared_loved_count')::int >= 1)
            OR (COALESCE((m ->> 'flavour_profile') ->> 'scored_count', '0')::int >= 3
                AND COALESCE((m ->> 'my_flavour_profile') ->> 'scored_count', '0')::int >= 3
                AND ((m ->> 'shared_wishlist_count')::int >= 1 OR COALESCE(jsonb_array_length(m -> 'shared_distilleries'), 0) >= 1))
            OR (m ->> 'shared_wishlist_count')::int >= 2
          ))
        )
    ) numbered
    ORDER BY rn
    LIMIT v_limit
  ), '[]'::jsonb);
END;
$$;

-- ── Full palate preview for one person ────────────────────────────────────────
-- Allowed when the candidate is discoverable, or when any follow relationship
-- (pending or accepted, either direction) already exists between the pair.
CREATE OR REPLACE FUNCTION public.get_taste_palate(p_candidate_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_me uuid := auth.uid();
  v_meta jsonb;
  v_ok boolean := false;
BEGIN
  IF v_me IS NULL OR p_candidate_id IS NULL OR p_candidate_id = v_me THEN RETURN NULL; END IF;
  SELECT raw_user_meta_data INTO v_meta FROM auth.users WHERE id = p_candidate_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  v_ok := public._taste_discovery(v_meta) IN ('matches', 'public')
       OR EXISTS (SELECT 1 FROM public.subscriptions s
                   WHERE (s.follower_id = v_me AND s.following_id = p_candidate_id)
                      OR (s.follower_id = p_candidate_id AND s.following_id = v_me));
  IF NOT v_ok THEN RETURN NULL; END IF;
  RETURN public._taste_match(v_me, p_candidate_id);
END;
$$;

-- ── People who loved (or are hunting) one specific bottle ─────────────────────
CREATE OR REPLACE FUNCTION public.get_bottle_kindred(
  p_catalogue_id uuid DEFAULT NULL,
  p_name text DEFAULT NULL,
  p_distillery text DEFAULT NULL,
  p_list text DEFAULT 'journal',
  p_limit int DEFAULT 5)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_me uuid := auth.uid();
  v_meta jsonb;
  v_limit int := LEAST(GREATEST(COALESCE(p_limit, 5), 1), 10);
  v_list text := CASE WHEN COALESCE(p_list, 'journal') = 'wishlist' THEN 'wishlist' ELSE 'journal' END;
BEGIN
  IF v_me IS NULL THEN RETURN '[]'::jsonb; END IF;
  SELECT raw_user_meta_data INTO v_meta FROM auth.users WHERE id = v_me;
  IF public._taste_discovery(v_meta) = 'private' THEN RETURN '[]'::jsonb; END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(mrow ORDER BY rn)
    FROM (
      SELECT mrow, ROW_NUMBER() OVER (
        ORDER BY (mrow ->> 'score')::numeric DESC NULLS LAST,
                 (mrow ->> 'their_rating')::numeric DESC) AS rn
      FROM (
        SELECT public._taste_match(v_me, cand.id)
               || jsonb_build_object('their_rating', cand.best_rating, 'on_wishlist', v_list = 'wishlist') AS mrow
        FROM (
          SELECT u.id, MAX(w.rating)::numeric AS best_rating
          FROM auth.users u
          JOIN public.whiskies w ON w.user_id = u.id AND w.list = v_list
          WHERE u.id <> v_me
            AND public._taste_discovery(u.raw_user_meta_data) IN ('matches', 'public')
            AND NOT EXISTS (SELECT 1 FROM public.taste_match_dismissals d
                             WHERE d.user_id = v_me AND d.candidate_id = u.id)
            AND (
              (p_catalogue_id IS NOT NULL AND w.catalogue_id = p_catalogue_id)
              OR (p_catalogue_id IS NULL AND p_name IS NOT NULL
                  AND LOWER(TRIM(w.name)) = LOWER(TRIM(p_name))
                  AND LOWER(COALESCE(w.distillery, '')) = LOWER(COALESCE(p_distillery, '')))
            )
            AND (v_list = 'wishlist' OR w.rating >= 4)
          GROUP BY u.id
        ) cand
      ) ranked
      WHERE mrow IS NOT NULL
    ) numbered
    ORDER BY rn
    LIMIT v_limit
  ), '[]'::jsonb);
END;
$$;

-- ── Dismiss / restore a suggestion ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.dismiss_taste_match(p_candidate_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR p_candidate_id IS NULL THEN RETURN false; END IF;
  INSERT INTO public.taste_match_dismissals (user_id, candidate_id)
  VALUES (auth.uid(), p_candidate_id)
  ON CONFLICT (user_id, candidate_id) DO NOTHING;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.undismiss_taste_match(p_candidate_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR p_candidate_id IS NULL THEN RETURN false; END IF;
  DELETE FROM public.taste_match_dismissals
   WHERE user_id = auth.uid() AND candidate_id = p_candidate_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.get_taste_matches(int, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_taste_palate(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_bottle_kindred(uuid, text, text, text, int) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.dismiss_taste_match(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.undismiss_taste_match(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_taste_matches(int, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_taste_palate(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_bottle_kindred(uuid, text, text, text, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dismiss_taste_match(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.undismiss_taste_match(uuid) TO authenticated;

-- ── Public profile: add display name + flavour aggregates (opt-in only) ───────
CREATE OR REPLACE FUNCTION public.get_public_profile(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
declare
  v_meta jsonb;
  v_email text;
  v_result jsonb;
begin
  select raw_user_meta_data, email into v_meta, v_email
  from auth.users
  where id = p_user_id;

  if v_meta is null or public._taste_discovery(v_meta) <> 'public' then
    return null;
  end if;

  select jsonb_build_object(
    'display_name', public._taste_display_name(v_meta, v_email),
    'flavour_profile', public._taste_flavour_profile(p_user_id),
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

GRANT EXECUTE ON FUNCTION public.get_public_profile(uuid) TO anon, authenticated;

COMMIT;
