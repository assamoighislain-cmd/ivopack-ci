/*
# Restrict livreurs write operations to admins only

## Summary
Only users with the `admin` role can create, update, or delete livreurs (delivery drivers).
All authenticated users can still read the livreurs list (needed for order assignment).

## Changes
1. Drop existing INSERT/UPDATE/DELETE policies on `livreurs` that were scoped to `auth.uid() = user_id`.
2. Create new INSERT/UPDATE/DELETE policies restricted to users whose `user_profiles.role = 'admin'`.
3. SELECT policy remains unchanged (all authenticated users can read).

## Security
- INSERT: only admins (`WITH CHECK` verifies role = 'admin')
- UPDATE: only admins (`USING` and `WITH CHECK` verify role = 'admin')
- DELETE: only admins (`USING` verifies role = 'admin')
- SELECT: all authenticated users (unchanged)
*/

DROP POLICY IF EXISTS "insert_own_livreurs" ON livreurs;
DROP POLICY IF EXISTS "update_own_livreurs" ON livreurs;
DROP POLICY IF EXISTS "delete_own_livreurs" ON livreurs;

CREATE POLICY "insert_livreurs_admin_only" ON livreurs FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));

CREATE POLICY "update_livreurs_admin_only" ON livreurs FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));

CREATE POLICY "delete_livreurs_admin_only" ON livreurs FOR DELETE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));
