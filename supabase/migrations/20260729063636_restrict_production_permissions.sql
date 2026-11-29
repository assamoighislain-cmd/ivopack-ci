/*
# Restrict production order creation to admins only
# Restrict production report & material request submission to techniciens only
*/

-- production_orders: only admin (and assistante_direction via auth_user_role) can insert
DROP POLICY IF EXISTS "insert_production_orders" ON production_orders;
CREATE POLICY "insert_production_orders" ON production_orders FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id AND auth_user_role() = 'admin'
  );

-- production_orders: only admin can update (change status, edit details)
DROP POLICY IF EXISTS "update_production_orders" ON production_orders;
CREATE POLICY "update_production_orders" ON production_orders FOR UPDATE
  TO authenticated USING (auth_user_role() = 'admin');

-- production_orders: only admin can delete
DROP POLICY IF EXISTS "delete_production_orders" ON production_orders;
CREATE POLICY "delete_production_orders" ON production_orders FOR DELETE
  TO authenticated USING (auth_user_role() = 'admin');

-- production_reports: only technicien and agent_production can insert
-- auth_user_role() maps assistante_direction -> admin, so it won't match technicien/agent_production
-- We need the raw role, so we use a subquery to user_profiles
DROP POLICY IF EXISTS "insert_production_reports" ON production_reports;
CREATE POLICY "insert_production_reports" ON production_reports FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM user_profiles up
      WHERE up.id = auth.uid() AND up.role IN ('technicien', 'agent_production')
    )
  );

-- production_reports: only technicien and agent_production can update their own
DROP POLICY IF EXISTS "update_own_production_reports" ON production_reports;
CREATE POLICY "update_own_production_reports" ON production_reports FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role IN ('technicien', 'agent_production'))
  )
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role IN ('technicien', 'agent_production'))
  );

-- material_requests: only technicien and agent_production can insert
DROP POLICY IF EXISTS "insert_material_requests" ON material_requests;
CREATE POLICY "insert_material_requests" ON material_requests FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM user_profiles up
      WHERE up.id = auth.uid() AND up.role IN ('technicien', 'agent_production')
    )
  );

-- material_requests: techniciens can update their own; stock/admins can update (approve/fulfill)
DROP POLICY IF EXISTS "update_material_requests" ON material_requests;
CREATE POLICY "update_material_requests" ON material_requests FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles up WHERE up.id = auth.uid() AND up.role IN ('technicien', 'agent_production', 'admin', 'assistante_direction', 'stock'))
  );