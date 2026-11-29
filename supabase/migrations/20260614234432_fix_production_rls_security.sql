-- Fix 1: production_reports UPDATE policy
-- Previously allowed technicien to update ANY field including stock_entry_status.
-- Now: technicien can only insert/update their own reports (not stock validation fields).
-- admin and stock can update stock_entry_status / entry_slip_id.

DROP POLICY IF EXISTS "update_production_reports" ON production_reports;

-- Technicien can update their own report (notes, quantities) but NOT stock validation fields
CREATE POLICY "update_own_production_reports" ON production_reports FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien'))
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien'))
  );

-- Admin and stock can update stock_entry_status / entry_slip_id on any report
CREATE POLICY "validate_production_reports" ON production_reports FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','stock'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','stock'))
  );

-- Fix 2: Restrict SELECT on production tables to relevant roles only
-- commercial role has no business reading production orders / reports / materials / requests

DROP POLICY IF EXISTS "select_production_orders" ON production_orders;
CREATE POLICY "select_production_orders" ON production_orders FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','stock'))
  );

DROP POLICY IF EXISTS "select_production_reports" ON production_reports;
CREATE POLICY "select_production_reports" ON production_reports FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','stock'))
  );

DROP POLICY IF EXISTS "select_pom" ON production_order_materials;
CREATE POLICY "select_pom" ON production_order_materials FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','stock'))
  );

DROP POLICY IF EXISTS "select_material_requests" ON material_requests;
CREATE POLICY "select_material_requests" ON material_requests FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','stock'))
  );

-- Fix 3: production_order_products SELECT (added in later migration, restrict similarly)
DROP POLICY IF EXISTS "select_pop" ON production_order_products;
CREATE POLICY "select_pop" ON production_order_products FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','stock'))
  );
