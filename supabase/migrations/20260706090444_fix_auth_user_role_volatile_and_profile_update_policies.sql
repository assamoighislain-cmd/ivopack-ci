-- Fix 1: Change auth_user_role() from STABLE to VOLATILE.
-- STABLE allows PostgreSQL to cache the result within a statement, which causes
-- incorrect behaviour when the function reads from the same table being UPDATEd.
-- VOLATILE forces re-evaluation every time, making RLS reliable.
CREATE OR REPLACE FUNCTION auth_user_role()
RETURNS text
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM user_profiles WHERE id = auth.uid();
$$;

-- Fix 2: Also allow a user to update their own full_name (self-profile editing).
-- Admins can update anything. Non-admins can only update their own full_name.
DROP POLICY IF EXISTS "update_profiles" ON user_profiles;

CREATE POLICY "update_own_name" ON user_profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT role FROM user_profiles WHERE id = auth.uid())
  );

CREATE POLICY "admin_update_any_profile" ON user_profiles
  FOR UPDATE TO authenticated
  USING (auth_user_role() = 'admin')
  WITH CHECK (auth_user_role() = 'admin');

-- Fix 3: Clean up insert_profiles to use auth_user_role() (removes recursive subquery).
DROP POLICY IF EXISTS "insert_profiles" ON user_profiles;

CREATE POLICY "insert_profiles" ON user_profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = id
    OR auth_user_role() = 'admin'
  );
