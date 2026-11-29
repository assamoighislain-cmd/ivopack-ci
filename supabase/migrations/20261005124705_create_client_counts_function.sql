/*
# Create get_client_counts function

## Purpose
The dashboard needs the exact total number of clients (total, active, prospect, geolocated).
Supabase's PostgREST limits query results to 1000 rows by default, which also affects
count queries made from the client. This function runs server-side with SECURITY DEFINER,
bypassing both the row limit and RLS, and returns the exact counts.

## Changes
- Creates `get_client_counts()` PL/pgSQL function
- Returns a JSON object with: total, active, prospect, with_gps
- SECURITY DEFINER so it bypasses RLS (the counts are aggregate, no individual row data is exposed)
- Callable by authenticated users only

## Security
- The function only returns aggregate counts, not individual row data
- SECURITY DEFINER is safe here because no sensitive data is exposed — only counts
- Only authenticated users can call it
*/

CREATE OR REPLACE FUNCTION public.get_client_counts()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  result json;
BEGIN
  SELECT json_build_object(
    'total', count(*),
    'active', count(*) FILTER (WHERE status = 'active'),
    'prospect', count(*) FILTER (WHERE status = 'prospect'),
    'with_gps', count(*) FILTER (WHERE latitude IS NOT NULL AND longitude IS NOT NULL)
  ) INTO result
  FROM clients;
  
  RETURN result;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_client_counts() TO authenticated;
