/*
# Strict permissions:
# - production_orders: admin ONLY (not assistante_direction)
# - production_reports: technicien ONLY (not agent_production)
# - material_requests: technicien ONLY (not agent_production)
# - production_order_products / production_order_materials: admin ONLY
*/

-- We need a function that returns the RAW role (not mapped), since auth_user_role() maps assistante_direction -> admin
-- Use a direct subquery to user_profiles.role instead

-- production_orders: only admin (raw role) can insert
DROP POLICY IF EXISTS "insert_production_orders" ON production_orders;
CREATE POLICY "insert_production_orders" ON production_orders FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin')
  );

-- production_orders: only admin can update
DROP POLICY IF EXISTS "update_production_orders" ON production_orders;
CREATE POLICY "update_production_orders" ON production_orders FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin')
  );

-- production_orders: only admin can delete
DROP POLICY IF EXISTS "delete_production_orders" ON production_orders;
CREATE POLICY "delete_production_orders" ON production_orders FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin')
  );

-- production_reports: only technicien can insert
DROP POLICY IF EXISTS "insert_production_reports" ON production_reports;
CREATE POLICY "insert_production_reports" ON production_reports FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'technicien')
  );

-- production_reports: only technicien can update their own
DROP POLICY IF EXISTS "update_own_production_reports" ON production_reports;
CREATE POLICY "update_own_production_reports" ON production_reports FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'technicien')
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'technicien')
  );

-- material_requests: only technicien can insert
DROP POLICY IF EXISTS "insert_material_requests" ON material_requests;
CREATE POLICY "insert_material_requests" ON material_requests FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'technicien')
  );

-- material_requests: techniciens can update their own; stock/admins can update (approve/fulfill)
DROP POLICY IF EXISTS "update_material_requests" ON material_requests;
CREATE POLICY "update_material_requests" ON material_requests FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role IN ('technicien', 'admin', 'assistante_direction', 'stock'))
  );

-- production_order_products: only admin (raw) can insert/update/delete
DROP POLICY IF EXISTS "insert_pop" ON production_order_products;
CREATE POLICY "insert_pop" ON production_order_products FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin')
  );

DROP POLICY IF EXISTS "update_pop" ON production_order_products;
CREATE POLICY "update_pop" ON production_order_products FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin')
  );

DROP POLICY IF EXISTS "delete_pop" ON production_order_products;
CREATE POLICY "delete_pop" ON production_order_products FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin')
  );

-- production_order_materials: only admin (raw) can insert/update/delete
DROP POLICY IF EXISTS "insert_pom" ON production_order_materials;
CREATE POLICY "insert_pom" ON production_order_materials FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin')
  );

DROP POLICY IF EXISTS "update_pom" ON production_order_materials;
CREATE POLICY "update_pom" ON production_order_materials FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin')
  );

DROP POLICY IF EXISTS "delete_pom" ON production_order_materials;
CREATE POLICY "delete_pom" ON production_order_materials FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role = 'admin')
  );