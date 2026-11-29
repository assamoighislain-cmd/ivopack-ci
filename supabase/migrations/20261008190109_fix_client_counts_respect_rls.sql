/*
# Fix get_client_counts to respect RLS

## Problem
The get_client_counts function is defined as SECURITY DEFINER, owned by postgres.
This means it bypasses Row Level Security and counts ALL clients in the table,
regardless of which user is calling it. The Dashboard shows these full counts,
but the Client List page uses a normal SELECT (subject to RLS) and shows only
the clients the current user is allowed to see. This creates a mismatch:
e.g. a commercial sees total=2391 on the dashboard but only 50 clients in the list.

## Fix
Recreate the function as SECURITY INVOKER so it runs with the caller's privileges
and respects RLS — the counts will match exactly what the user can see in the list.
*/

DROP FUNCTION IF EXISTS get_client_counts();

CREATE FUNCTION get_client_counts()
RETURNS json
LANGUAGE plpgsql
SECURITY INVOKER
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