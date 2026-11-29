-- ────────────────────────────────────────────────────
-- 1. New user roles: agent_production, maintenancier
-- ────────────────────────────────────────────────────
ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS user_profiles_role_check;
ALTER TABLE user_profiles ADD CONSTRAINT user_profiles_role_check
  CHECK (role IN ('admin','commercial','stock','viewer','technicien','agent_production','maintenancier'));

-- 2. Production RLS: include agent_production alongside technicien
DROP POLICY IF EXISTS "insert_production_orders" ON production_orders;
CREATE POLICY "insert_production_orders" ON production_orders FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production'))
  );

DROP POLICY IF EXISTS "update_production_orders" ON production_orders;
CREATE POLICY "update_production_orders" ON production_orders FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production'))
  );

DROP POLICY IF EXISTS "select_production_orders" ON production_orders;
CREATE POLICY "select_production_orders" ON production_orders FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production','stock'))
  );

DROP POLICY IF EXISTS "insert_pom" ON production_order_materials;
CREATE POLICY "insert_pom" ON production_order_materials FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production')));
DROP POLICY IF EXISTS "update_pom" ON production_order_materials;
CREATE POLICY "update_pom" ON production_order_materials FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production')));
DROP POLICY IF EXISTS "delete_pom" ON production_order_materials;
CREATE POLICY "delete_pom" ON production_order_materials FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production')));

DROP POLICY IF EXISTS "select_pom" ON production_order_materials;
CREATE POLICY "select_pom" ON production_order_materials FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production','stock')));

DROP POLICY IF EXISTS "insert_production_reports" ON production_reports;
CREATE POLICY "insert_production_reports" ON production_reports FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production'))
  );
DROP POLICY IF EXISTS "select_production_reports" ON production_reports;
CREATE POLICY "select_production_reports" ON production_reports FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production','stock')));
DROP POLICY IF EXISTS "update_own_production_reports" ON production_reports;
CREATE POLICY "update_own_production_reports" ON production_reports FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production')))
  WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production')));

DROP POLICY IF EXISTS "insert_material_requests" ON material_requests;
CREATE POLICY "insert_material_requests" ON material_requests FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production'))
  );
DROP POLICY IF EXISTS "select_material_requests" ON material_requests;
CREATE POLICY "select_material_requests" ON material_requests FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production','stock')));

-- production_order_products select
DROP POLICY IF EXISTS "select_pop" ON production_order_products;
CREATE POLICY "select_pop" ON production_order_products FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien','agent_production','stock')));

-- ────────────────────────────────────────────────────
-- 3. Equipment table
-- ────────────────────────────────────────────────────
CREATE TABLE equipment (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID REFERENCES auth.users(id) NOT NULL,
  name                  TEXT NOT NULL,
  reference             TEXT,
  category              TEXT NOT NULL DEFAULT 'machine'
                          CHECK (category IN ('machine','vehicule','outil','infrastructure','autre')),
  location              TEXT,
  status                TEXT NOT NULL DEFAULT 'operational'
                          CHECK (status IN ('operational','maintenance','broken','decommissioned')),
  last_maintenance_date DATE,
  next_maintenance_date DATE,
  notes                 TEXT,
  created_at            TIMESTAMPTZ DEFAULT now(),
  updated_at            TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE equipment ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_equipment" ON equipment FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier','stock')));
CREATE POLICY "insert_equipment" ON equipment FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier')));
CREATE POLICY "update_equipment" ON equipment FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier')));
CREATE POLICY "delete_equipment" ON equipment FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));

-- ────────────────────────────────────────────────────
-- 4. Maintenance orders
-- ────────────────────────────────────────────────────
CREATE TABLE maintenance_orders (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID REFERENCES auth.users(id) NOT NULL,
  equipment_id   UUID REFERENCES equipment(id) ON DELETE CASCADE NOT NULL,
  reference      TEXT NOT NULL,
  title          TEXT NOT NULL,
  type           TEXT NOT NULL DEFAULT 'corrective'
                   CHECK (type IN ('preventive','corrective','urgent')),
  priority       TEXT NOT NULL DEFAULT 'medium'
                   CHECK (priority IN ('low','medium','high','critical')),
  status         TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','in_progress','completed','cancelled')),
  description    TEXT,
  planned_date   DATE,
  completed_date DATE,
  duration_hours NUMERIC CHECK (duration_hours >= 0),
  notes          TEXT,
  created_at     TIMESTAMPTZ DEFAULT now(),
  updated_at     TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE maintenance_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_mo" ON maintenance_orders FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier','stock')));
CREATE POLICY "insert_mo" ON maintenance_orders FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier')));
CREATE POLICY "update_mo" ON maintenance_orders FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier')));
CREATE POLICY "delete_mo" ON maintenance_orders FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));

-- ────────────────────────────────────────────────────
-- 5. Maintenance parts used
-- ────────────────────────────────────────────────────
CREATE TABLE maintenance_parts_used (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     UUID REFERENCES maintenance_orders(id) ON DELETE CASCADE NOT NULL,
  product_id   UUID REFERENCES products(id) ON DELETE SET NULL,
  part_name    TEXT NOT NULL,
  quantity_used NUMERIC NOT NULL CHECK (quantity_used > 0),
  unit         TEXT NOT NULL DEFAULT 'unité',
  created_at   TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE maintenance_parts_used ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_mpu" ON maintenance_parts_used FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier','stock')));
CREATE POLICY "insert_mpu" ON maintenance_parts_used FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier')));
CREATE POLICY "update_mpu" ON maintenance_parts_used FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier')));
CREATE POLICY "delete_mpu" ON maintenance_parts_used FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','maintenancier')));
