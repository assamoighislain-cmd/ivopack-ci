/*
# Fix clients SELECT policy to include user_id ownership

## Problem
The `select_clients` policy allowed:
- admin/stock/viewer roles to see ALL clients
- commercials to see only clients where they are the linked commercial (commercial_id match)

This meant:
1. A user who owns clients (user_id match) but has no commercial link could not see their own clients.
2. 1104 clients owned by a user with no user_profiles row were invisible to that user.
3. The `select_clients_for_assigned_livreurs` policy covers livreurs, but there was no "see clients you own" path.

## Fix
Update the `select_clients` SELECT policy to also allow seeing clients where `auth.uid() = user_id`.
This is a minimal, additive change: the user who created the client should always be able to see it.

## Security
- No new tables.
- The policy is still deny-by-default; we only add one more OR condition.
- The ownership check `auth.uid() = user_id` is already used in INSERT/UPDATE/DELETE policies, so this is consistent.
*/

DROP POLICY IF EXISTS "select_clients" ON clients;

CREATE POLICY "select_clients"
ON clients FOR SELECT
TO authenticated
USING (
  auth_user_role() = ANY (ARRAY['admin'::text, 'stock'::text, 'viewer'::text])
  OR auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM commercials
    WHERE commercials.auth_user_id = auth.uid()
    AND commercials.id = clients.commercial_id
  )
);
