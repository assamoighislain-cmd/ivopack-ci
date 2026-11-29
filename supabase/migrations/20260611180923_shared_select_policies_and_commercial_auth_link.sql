-- Link a commercial record to an auth user account
ALTER TABLE commercials ADD COLUMN IF NOT EXISTS auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS commercials_auth_user_id_idx ON commercials(auth_user_id) WHERE auth_user_id IS NOT NULL;

-- Allow all authenticated users to SELECT shared organization data
DROP POLICY IF EXISTS "select_own_commercials" ON commercials;
CREATE POLICY "select_commercials" ON commercials FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "select_own_clients" ON clients;
CREATE POLICY "select_clients" ON clients FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "select_own_products" ON products;
CREATE POLICY "select_products" ON products FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "select_own_orders" ON orders;
CREATE POLICY "select_orders" ON orders FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "select_own_order_items" ON order_items;
CREATE POLICY "select_order_items" ON order_items FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "select_own_stock" ON stock;
CREATE POLICY "select_stock" ON stock FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "select_own_stock_movements" ON stock_movements;
CREATE POLICY "select_stock_movements" ON stock_movements FOR SELECT TO authenticated USING (true);
