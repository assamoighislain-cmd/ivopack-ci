-- 1. Add 'livreur' to user_profiles role CHECK constraint
ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS user_profiles_role_check;
ALTER TABLE user_profiles ADD CONSTRAINT user_profiles_role_check
  CHECK (role IN ('admin', 'commercial', 'stock', 'viewer', 'technicien', 'agent_production', 'maintenancier', 'livreur'));

-- 2. Add auth_user_id to livreurs table
ALTER TABLE livreurs ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS livreurs_auth_user_id_unique ON livreurs(auth_user_id) WHERE auth_user_id IS NOT NULL;

-- 3. Allow livreurs to SELECT orders assigned to them
CREATE POLICY "select_livreur_assigned_orders" ON orders FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM livreurs
      WHERE livreurs.id = orders.livreur_id
        AND livreurs.auth_user_id = auth.uid()
    )
  );

-- 4. Allow livreurs to UPDATE orders assigned to them (to mark as delivered)
CREATE POLICY "update_livreur_assigned_orders" ON orders FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM livreurs
      WHERE livreurs.id = orders.livreur_id
        AND livreurs.auth_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM livreurs
      WHERE livreurs.id = orders.livreur_id
        AND livreurs.auth_user_id = auth.uid()
    )
  );

-- 5. Allow livreurs to SELECT order_items for their assigned orders
CREATE POLICY "select_livreur_assigned_order_items" ON order_items FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM orders
      JOIN livreurs ON livreurs.id = orders.livreur_id
      WHERE orders.id = order_items.order_id
        AND livreurs.auth_user_id = auth.uid()
    )
  );
