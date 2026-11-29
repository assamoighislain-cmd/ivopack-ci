-- 1. Add piece_rechange to product categories
DO $$ BEGIN
  ALTER TABLE products DROP CONSTRAINT IF EXISTS products_category_check;
EXCEPTION WHEN others THEN NULL;
END $$;
ALTER TABLE products ADD CONSTRAINT products_category_check
  CHECK (category IN ('produit_fini','matiere_premiere','emballage','autre','piece_rechange'));

-- 2. Add technicien to user roles
DO $$ BEGIN
  ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS user_profiles_role_check;
EXCEPTION WHEN others THEN NULL;
END $$;
ALTER TABLE user_profiles ADD CONSTRAINT user_profiles_role_check
  CHECK (role IN ('admin','commercial','stock','viewer','technicien'));

-- 3. Ordres de fabrication
CREATE TABLE production_orders (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID REFERENCES auth.users(id) NOT NULL,
  reference      TEXT NOT NULL,
  product_name   TEXT NOT NULL,
  product_id     UUID REFERENCES products(id) ON DELETE SET NULL,
  quantity_planned  INTEGER NOT NULL CHECK (quantity_planned > 0),
  quantity_produced INTEGER NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft','in_progress','completed','cancelled')),
  planned_start  DATE,
  planned_end    DATE,
  notes          TEXT,
  created_at     TIMESTAMPTZ DEFAULT now(),
  updated_at     TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE production_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_production_orders" ON production_orders FOR SELECT
  TO authenticated USING (true);
CREATE POLICY "insert_production_orders" ON production_orders FOR INSERT
  TO authenticated WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien'))
  );
CREATE POLICY "update_production_orders" ON production_orders FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien'))
  );
CREATE POLICY "delete_production_orders" ON production_orders FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 4. Matières / composants liés à un ordre de fabrication
CREATE TABLE production_order_materials (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id       UUID REFERENCES production_orders(id) ON DELETE CASCADE NOT NULL,
  product_id     UUID REFERENCES products(id) ON DELETE SET NULL,
  material_name  TEXT NOT NULL,
  quantity_needed NUMERIC NOT NULL CHECK (quantity_needed > 0),
  unit           TEXT NOT NULL DEFAULT 'unité',
  created_at     TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE production_order_materials ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_pom" ON production_order_materials FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_pom" ON production_order_materials FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien')));
CREATE POLICY "update_pom" ON production_order_materials FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien')));
CREATE POLICY "delete_pom" ON production_order_materials FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien')));

-- 5. Rapports de production
CREATE TABLE production_reports (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID REFERENCES auth.users(id) NOT NULL,
  order_id          UUID REFERENCES production_orders(id) ON DELETE CASCADE NOT NULL,
  quantity_produced INTEGER NOT NULL CHECK (quantity_produced >= 0),
  quantity_rejected INTEGER NOT NULL DEFAULT 0,
  notes             TEXT,
  reported_at       TIMESTAMPTZ DEFAULT now(),
  created_at        TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE production_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_production_reports" ON production_reports FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_production_reports" ON production_reports FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien'))
  );
CREATE POLICY "update_production_reports" ON production_reports FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien')));
CREATE POLICY "delete_production_reports" ON production_reports FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));

-- Trigger: met à jour quantity_produced sur l'ordre de fabrication
CREATE OR REPLACE FUNCTION sync_order_quantity_produced()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  UPDATE production_orders
  SET quantity_produced = (
    SELECT COALESCE(SUM(quantity_produced), 0)
    FROM production_reports
    WHERE order_id = COALESCE(NEW.order_id, OLD.order_id)
  ),
  updated_at = now()
  WHERE id = COALESCE(NEW.order_id, OLD.order_id);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_order_qty
AFTER INSERT OR UPDATE OR DELETE ON production_reports
FOR EACH ROW EXECUTE FUNCTION sync_order_quantity_produced();

-- 6. Besoins de production (demandes de matières au stock)
CREATE TABLE material_requests (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID REFERENCES auth.users(id) NOT NULL,
  order_id       UUID REFERENCES production_orders(id) ON DELETE CASCADE NOT NULL,
  product_id     UUID REFERENCES products(id) ON DELETE SET NULL,
  material_name  TEXT NOT NULL,
  quantity_needed NUMERIC NOT NULL CHECK (quantity_needed > 0),
  unit           TEXT NOT NULL DEFAULT 'unité',
  status         TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','approved','fulfilled','rejected')),
  notes          TEXT,
  response_notes TEXT,
  created_at     TIMESTAMPTZ DEFAULT now(),
  updated_at     TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE material_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_material_requests" ON material_requests FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_material_requests" ON material_requests FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id AND
    EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien'))
  );
CREATE POLICY "update_material_requests" ON material_requests FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','stock','technicien')));
CREATE POLICY "delete_material_requests" ON material_requests FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));
