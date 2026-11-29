-- ============================================================
-- SÉCURITÉ DB : correction des politiques RLS trop permissives
-- ============================================================

-- ─────────────────────────────────────────────────────────────
-- 1. production_report_products — remplacer QUAL=true
-- ─────────────────────────────────────────────────────────────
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
          OR EXISTS (
            SELECT 1 FROM user_profiles
            WHERE id = auth.uid()
              AND role = ANY(ARRAY['admin','technicien','agent_production','stock'])
          )
        )
    )
  );

CREATE POLICY "insert_production_report_products" ON production_report_products
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_report_products.report_id
        AND pr.user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM user_profiles
          WHERE id = auth.uid()
            AND role = ANY(ARRAY['admin','technicien','agent_production'])
        )
    )
  );

CREATE POLICY "update_production_report_products" ON production_report_products
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_report_products.report_id
        AND (
          pr.user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_report_products.report_id
        AND (
          pr.user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
        )
    )
  );

CREATE POLICY "delete_production_report_products" ON production_report_products
  FOR DELETE TO authenticated USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_report_products.report_id
        AND (
          pr.user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
        )
    )
  );

-- ─────────────────────────────────────────────────────────────
-- 2. production_stops — remplacer QUAL=true
-- ─────────────────────────────────────────────────────────────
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
          OR EXISTS (
            SELECT 1 FROM user_profiles
            WHERE id = auth.uid()
              AND role = ANY(ARRAY['admin','technicien','agent_production','stock'])
          )
        )
    )
  );

CREATE POLICY "insert_production_stops" ON production_stops
  FOR INSERT TO authenticated WITH CHECK (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_stops.report_id
        AND pr.user_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM user_profiles
          WHERE id = auth.uid()
            AND role = ANY(ARRAY['admin','technicien','agent_production'])
        )
    )
  );

CREATE POLICY "update_production_stops" ON production_stops
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_stops.report_id
        AND (
          pr.user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_stops.report_id
        AND (
          pr.user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
        )
    )
  );

CREATE POLICY "delete_production_stops" ON production_stops
  FOR DELETE TO authenticated USING (
    EXISTS (
      SELECT 1 FROM production_reports pr
      WHERE pr.id = production_stops.report_id
        AND (
          pr.user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
        )
    )
  );

-- ─────────────────────────────────────────────────────────────
-- 3. user_profiles SELECT — restreindre : proprio + admin
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "select_profiles" ON user_profiles;

CREATE POLICY "select_profiles" ON user_profiles
  FOR SELECT TO authenticated USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM user_profiles up
      WHERE up.id = auth.uid() AND up.role = 'admin'
    )
  );

-- ─────────────────────────────────────────────────────────────
-- 4. stock DELETE — ajouter accès admin/stock
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "delete_own_stock" ON stock;

CREATE POLICY "delete_own_stock" ON stock
  FOR DELETE TO authenticated USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid() AND role = ANY(ARRAY['admin','stock'])
    )
  );

-- ─────────────────────────────────────────────────────────────
-- 5. stock_movements SELECT — restreindre aux rôles concernés
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "select_stock_movements" ON stock_movements;

CREATE POLICY "select_stock_movements" ON stock_movements
  FOR SELECT TO authenticated USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM user_profiles
      WHERE id = auth.uid()
        AND role = ANY(ARRAY['admin','stock','technicien','agent_production'])
    )
  );

-- ─────────────────────────────────────────────────────────────
-- 6. commercials UPDATE/DELETE — autoriser les admins
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "update_own_commercials" ON commercials;
DROP POLICY IF EXISTS "delete_own_commercials" ON commercials;

CREATE POLICY "update_own_commercials" ON commercials
  FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  )
  WITH CHECK (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "delete_own_commercials" ON commercials
  FOR DELETE TO authenticated USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- ─────────────────────────────────────────────────────────────
-- 7. livreurs UPDATE/DELETE — autoriser les admins
-- ─────────────────────────────────────────────────────────────
DROP POLICY IF EXISTS "update_own_livreurs" ON livreurs;
DROP POLICY IF EXISTS "delete_own_livreurs" ON livreurs;

CREATE POLICY "update_own_livreurs" ON livreurs
  FOR UPDATE TO authenticated
  USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  )
  WITH CHECK (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "delete_own_livreurs" ON livreurs
  FOR DELETE TO authenticated USING (
    auth.uid() = user_id
    OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  );
