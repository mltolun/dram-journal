-- ABV for manually-entered whiskies.
--
-- Until this migration is applied to the hosted project, the client keeps
-- stripping `abv` on insert/update (see useWhiskies.js) and the entry form
-- folds ABV into the age string ("12 · 46%") so nothing is lost.
-- After applying, remove `abv` from the strip-list in useWhiskies.js and
-- drop the age-folding in WhiskyModal.save().

alter table public.whiskies
  add column if not exists abv text;

-- Best-effort backfill: pull a trailing "· 46%" segment out of age strings
-- written by the interim folding behaviour.
update public.whiskies
set abv = trim((regexp_match(age, '·\s*([0-9.]+%?)\s*$'))[1]),
    age = trim(regexp_replace(age, '\s*·\s*[0-9.]+%?\s*$', ''))
where abv is null
  and age ~ '·\s*[0-9.]+%?\s*$';
