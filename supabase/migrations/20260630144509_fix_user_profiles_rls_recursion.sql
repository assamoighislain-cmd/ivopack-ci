-- Fix: self-referential RLS on user_profiles causes infinite recursion.
-- Solution: SECURITY DEFINER function bypasses RLS when checking the caller's role.

CREATE OR REPLACE FUNCTION auth_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM user_profiles WHERE id = auth.uid();
$$;

-- Rebuild select_profiles without recursive subquery
DROP POLICY IF EXISTS "select_profiles" ON user_profiles;

CREATE POLICY "select_profiles" ON user_profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR auth_user_role() = 'admin'
  );

-- Rebuild update/delete policies on user_profiles using the same function
DROP POLICY IF EXISTS "update_profiles" ON user_profiles;
DROP POLICY IF EXISTS "delete_profiles" ON user_profiles;

CREATE POLICY "update_profiles" ON user_profiles
  FOR UPDATE TO authenticated
  USING (auth_user_role() = 'admin')
  WITH CHECK (auth_user_role() = 'admin');

CREATE POLICY "delete_profiles" ON user_profiles
  FOR DELETE TO authenticated
  USING (auth_user_role() = 'admin');

-- Also fix all other policies that use recursive user_profiles subqueries
-- production_report_products
DROP POLICY IF EXISTS "select_production_report_products" ON production_report_products;
DROP POLICY IF EXISTS "insert_production_report_products" ON production_report_products;
DROP POLICY IF EXISTS "update_production_report_products" ON production_report_products;
DROP POLICY IF EXISTS "delete_production_report_products" ON production_report_products;

CREATE POLICY "select_production_report_products" ON production_report_products
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_report_products.report_id
        AND (
          pr.user_id = auth.uid()
          OR auth_user_role() = ANY(ARRAY['admin','technicien','agent_production','stock'])
        )
    )
  );

CREATE POLICY "insert_production_report_products" ON production_report_products
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_report_products.report_id
        AND pr.user_id = auth.uid()
        AND auth_user_role() = ANY(ARRAY['admin','technicien','agent_production'])
    )
  );

CREATE POLICY "update_production_report_products" ON production_report_products
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_report_products.report_id
        AND (pr.user_id = auth.uid() OR auth_user_role() = 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_report_products.report_id
        AND (pr.user_id = auth.uid() OR auth_user_role() = 'admin')
    )
  );

CREATE POLICY "delete_production_report_products" ON production_report_products
  FOR DELETE TO authenticated USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_report_products.report_id
        AND (pr.user_id = auth.uid() OR auth_user_role() = 'admin')
    )
  );

-- production_stops
DROP POLICY IF EXISTS "select_production_stops" ON production_stops;
DROP POLICY IF EXISTS "insert_production_stops" ON production_stops;
DROP POLICY IF EXISTS "update_production_stops" ON production_stops;
DROP POLICY IF EXISTS "delete_production_stops" ON production_stops;

CREATE POLICY "select_production_stops" ON production_stops
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_stops.report_id
        AND (
          pr.user_id = auth.uid()
          OR auth_user_role() = ANY(ARRAY['admin','technicien','agent_production','stock'])
        )
    )
  );

CREATE POLICY "insert_production_stops" ON production_stops
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_stops.report_id
        AND pr.user_id = auth.uid()
        AND auth_user_role() = ANY(ARRAY['admin','technicien','agent_production'])
    )
  );

CREATE POLICY "update_production_stops" ON production_stops
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_stops.report_id
        AND (pr.user_id = auth.uid() OR auth_user_role() = 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_stops.report_id
        AND (pr.user_id = auth.uid() OR auth_user_role() = 'admin')
    )
  );

CREATE POLICY "delete_production_stops" ON production_stops
  FOR DELETE TO authenticated USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_stops.report_id
        AND (pr.user_id = auth.uid() OR auth_user_role() = 'admin')
    )
  );

-- stock DELETE
DROP POLICY IF EXISTS "delete_own_stock" ON stock;
CREATE POLICY "delete_own_stock" ON stock
  FOR DELETE TO authenticated USING (
    auth.uid() = user_id
    OR auth_user_role() = ANY(ARRAY['admin','stock'])
  );

-- stock_movements SELECT
DROP POLICY IF EXISTS "select_stock_movements" ON stock_movements;
CREATE POLICY "select_stock_movements" ON stock_movements
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR auth_user_role() = ANY(ARRAY['admin','stock','technicien','agent_production'])
  );

-- commercials UPDATE/DELETE
DROP POLICY IF EXISTS "update_own_commercials" ON commercials;
DROP POLICY IF EXISTS "delete_own_commercials" ON commercials;

CREATE POLICY "update_own_commercials" ON commercials
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR auth_user_role() = 'admin');

CREATE POLICY "delete_own_commercials" ON commercials
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = 'admin');

-- livreurs UPDATE/DELETE
DROP POLICY IF EXISTS "update_own_livreurs" ON livreurs;
DROP POLICY IF EXISTS "delete_own_livreurs" ON livreurs;

CREATE POLICY "update_own_livreurs" ON livreurs
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR auth_user_role() = 'admin');

CREATE POLICY "delete_own_livreurs" ON livreurs
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = 'admin');
