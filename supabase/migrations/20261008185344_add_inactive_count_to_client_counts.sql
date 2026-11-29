/*
# Add inactive count to get_client_counts function

## Problem
The get_client_counts function returns total, active, prospect, and with_gps counts.
The Dashboard shows "Total clients", "Clients actifs", and "Prospects" — but the 20
clients with status 'inactive' are counted in the total yet never displayed as a category,
creating a discrepancy (total != active + prospect).

## Changes
- Recreate get_client_counts to also return 'inactive' count
- The Dashboard will be updated to display this count as a fourth category
*/

DROP FUNCTION IF EXISTS get_client_counts();

CREATE FUNCTION get_client_counts()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result json;
BEGIN
  SELECT json_build_object(
    'total', count(*),
    'active', count(*) FILTER (WHERE status = 'active'),
    'prospect', count(*) FILTER (WHERE status = 'prospect'),
    'inactive', count(*) FILTER (WHERE status = 'inactive'),
    'with_gps', count(*) FILTER (WHERE latitude IS NOT NULL AND longitude IS NOT NULL)
  ) INTO result
  FROM clients;

  RETURN result;
END;
$$;