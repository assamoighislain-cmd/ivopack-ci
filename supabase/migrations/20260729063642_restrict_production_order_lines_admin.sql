/*
# Restrict production order product & material line edits to admins only
# (These are part of order creation/editing, which is admin-only)
*/

-- production_order_products: only admin can insert/update/delete
DROP POLICY IF EXISTS "insert_pop" ON production_order_products;
CREATE POLICY "insert_pop" ON production_order_products FOR INSERT
  TO authenticated WITH CHECK (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "update_pop" ON production_order_products;
CREATE POLICY "update_pop" ON production_order_products FOR UPDATE
  TO authenticated USING (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "delete_pop" ON production_order_products;
CREATE POLICY "delete_pop" ON production_order_products FOR DELETE
  TO authenticated USING (auth_user_role() = 'admin');

-- production_order_materials: only admin can insert/update/delete
DROP POLICY IF EXISTS "insert_pom" ON production_order_materials;
CREATE POLICY "insert_pom" ON production_order_materials FOR INSERT
  TO authenticated WITH CHECK (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "update_pom" ON production_order_materials;
CREATE POLICY "update_pom" ON production_order_materials FOR UPDATE
  TO authenticated USING (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "delete_pom" ON production_order_materials;
CREATE POLICY "delete_pom" ON production_order_materials FOR DELETE
  TO authenticated USING (auth_user_role() = 'admin');