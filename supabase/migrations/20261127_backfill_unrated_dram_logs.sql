-- Journal entries saved without a rating used to send rating = 0 to dram_logs,
-- which the 1–5 CHECK rejects, so their first dram log was silently dropped
-- (card showed "0 drams", entry missing from the Timeline). The client now
-- sends NULL; this backfills the logs that were lost. Idempotent: it only
-- touches journal entries that have no dram log at all.

INSERT INTO public.dram_logs (user_id, whisky_id, whisky_name, whisky_distillery, tasted_at, rating, notes, created_at)
SELECT
  w.user_id,
  w.id,
  w.name,
  w.distillery,
  COALESCE((NULLIF(w.date::text, '')::date + interval '12 hours')::timestamptz, w.created_at),
  NULLIF(w.rating, 0),
  NULLIF(w.notes, ''),
  w.created_at
FROM public.whiskies w
WHERE w.list = 'journal'
  AND NOT EXISTS (
    SELECT 1 FROM public.dram_logs d WHERE d.whisky_id = w.id
  );
