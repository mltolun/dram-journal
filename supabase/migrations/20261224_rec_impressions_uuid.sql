-- rec_impressions.catalogue_id was created as bigint, but catalogue.id is uuid
-- (whiskies.catalogue_id is uuid too and recommendation payloads carry uuids).
-- Every impression insert therefore failed with HTTP 400 and the weekly
-- recommendation feedback loop recorded nothing. Recreate the column as uuid;
-- any pre-existing bigint values cannot be cast to uuid, so they are nulled
-- (in practice the table is empty because no insert ever succeeded).

alter table public.rec_impressions
  drop column if exists catalogue_id;

alter table public.rec_impressions
  add column catalogue_id uuid;
