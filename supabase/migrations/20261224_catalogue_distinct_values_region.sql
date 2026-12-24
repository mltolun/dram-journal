-- Allow the Region field to autocomplete real region names instead of countries.
-- (The previous function only whitelisted distillery/country, and WhiskyModal's
-- Region field was pointing at the country column.)
CREATE OR REPLACE FUNCTION public.catalogue_distinct_values(
  p_column text,
  p_query  text,
  p_limit  int DEFAULT 12
)
RETURNS SETOF text
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
AS $$
DECLARE
  col text := lower(trim(coalesce(p_column, '')));
BEGIN
  IF col NOT IN ('distillery', 'country', 'region') THEN
    RAISE EXCEPTION 'unsupported catalogue column: %', p_column;
  END IF;

  RETURN QUERY EXECUTE format(
    'SELECT DISTINCT %I FROM public.catalogue '
    'WHERE %I ILIKE $1 AND %I IS NOT NULL '
    'ORDER BY %I ASC LIMIT $2',
    col, col, col, col
  ) USING '%' || coalesce(p_query, '') || '%', greatest(coalesce(p_limit, 12), 1);
END;
$$;
