/*
# Add "Assistante de direction" role with admin privileges

## Strategy
Instead of rewriting ~80 RLS policies to add a new role, we:
1. Add 'assistante_direction' to the user_profiles CHECK constraint.
2. Modify auth_user_role() to map 'assistante_direction' → 'admin' so all
   policies that use auth_user_role() automatically grant admin access.
3. Convert all raw-subquery policies (those using
   EXISTS(SELECT 1 FROM user_profiles WHERE ... role = 'admin') or
   role = ANY(ARRAY[... 'admin' ...])) to use auth_user_role() instead.
   This ensures the new role is treated as admin everywhere.
4. Update the guard_order_delivering_status() trigger to accept
   'assistante_direction' as an admin-equivalent role.
*/

-- Step 1: Drop the old CHECK constraint and add a new one with the new role
ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS user_profiles_role_check;
ALTER TABLE user_profiles ADD CONSTRAINT user_profiles_role_check
  CHECK (role IN ('admin', 'commercial', 'stock', 'viewer', 'technicien', 'agent_production', 'maintenancier', 'livreur', 'assistante_direction'));

-- Step 2: Modify auth_user_role() to map 'assistante_direction' → 'admin'
CREATE OR REPLACE FUNCTION auth_user_role()
RETURNS text
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN role = 'assistante_direction' THEN 'admin'
    ELSE role
  END
  FROM user_profiles WHERE id = auth.uid();
$$;

-- Step 3: Convert all raw-subquery policies to use auth_user_role()
-- We replace EXISTS(SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = ...)
-- with auth_user_role() = ... or auth_user_role() = ANY(ARRAY[...])

-- clients
DROP POLICY IF EXISTS "delete_own_clients" ON clients;
CREATE POLICY "delete_own_clients" ON clients FOR DELETE
  TO authenticated USING (
    auth.uid() = user_id
    OR auth_user_role() = 'admin'
    OR EXISTS (SELECT 1 FROM commercials WHERE commercials.auth_user_id = auth.uid() AND commercials.id = clients.commercial_id)
  );

DROP POLICY IF EXISTS "select_clients" ON clients;
CREATE POLICY "select_clients" ON clients FOR SELECT
  TO authenticated USING (
    auth_user_role() = ANY(ARRAY['admin', 'stock', 'viewer'])
    OR EXISTS (SELECT 1 FROM commercials WHERE commercials.auth_user_id = auth.uid() AND commercials.id = clients.commercial_id)
  );

DROP POLICY IF EXISTS "update_own_clients" ON clients;
CREATE POLICY "update_own_clients" ON clients FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    OR auth_user_role() = 'admin'
    OR EXISTS (SELECT 1 FROM commercials WHERE commercials.auth_user_id = auth.uid() AND commercials.id = clients.commercial_id)
  )
  WITH CHECK (
    auth.uid() = user_id
    OR auth_user_role() = 'admin'
    OR EXISTS (SELECT 1 FROM commercials WHERE commercials.auth_user_id = auth.uid() AND commercials.id = clients.commercial_id)
  );

-- delivery_slip_items
DROP POLICY IF EXISTS "delete_delivery_slip_items" ON delivery_slip_items;
CREATE POLICY "delete_delivery_slip_items" ON delivery_slip_items FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM delivery_slips WHERE delivery_slips.id = delivery_slip_items.slip_id AND (delivery_slips.user_id = auth.uid() OR auth_user_role() = 'admin'))
  );

DROP POLICY IF EXISTS "insert_delivery_slip_items" ON delivery_slip_items;
CREATE POLICY "insert_delivery_slip_items" ON delivery_slip_items FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM delivery_slips WHERE delivery_slips.id = delivery_slip_items.slip_id AND (delivery_slips.user_id = auth.uid() OR auth_user_role() = 'admin'))
  );

DROP POLICY IF EXISTS "update_delivery_slip_items" ON delivery_slip_items;
CREATE POLICY "update_delivery_slip_items" ON delivery_slip_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM delivery_slips WHERE delivery_slips.id = delivery_slip_items.slip_id AND (delivery_slips.user_id = auth.uid() OR auth_user_role() = 'admin'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM delivery_slips WHERE delivery_slips.id = delivery_slip_items.slip_id AND (delivery_slips.user_id = auth.uid() OR auth_user_role() = 'admin'))
  );

-- delivery_slips
DROP POLICY IF EXISTS "delete_delivery_slips" ON delivery_slips;
CREATE POLICY "delete_delivery_slips" ON delivery_slips FOR DELETE
  TO authenticated USING (auth.uid() = user_id OR auth_user_role() = 'admin');

DROP POLICY IF EXISTS "update_delivery_slips" ON delivery_slips;
CREATE POLICY "update_delivery_slips" ON delivery_slips FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR auth_user_role() = 'admin');

-- entry_slip_items
DROP POLICY IF EXISTS "delete_entry_slip_items" ON entry_slip_items;
CREATE POLICY "delete_entry_slip_items" ON entry_slip_items FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM entry_slips WHERE entry_slips.id = entry_slip_items.slip_id AND (entry_slips.user_id = auth.uid() OR auth_user_role() = 'admin'))
  );

DROP POLICY IF EXISTS "insert_entry_slip_items" ON entry_slip_items;
CREATE POLICY "insert_entry_slip_items" ON entry_slip_items FOR INSERT
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM entry_slips WHERE entry_slips.id = entry_slip_items.slip_id AND (entry_slips.user_id = auth.uid() OR auth_user_role() = 'admin'))
  );

DROP POLICY IF EXISTS "update_entry_slip_items" ON entry_slip_items;
CREATE POLICY "update_entry_slip_items" ON entry_slip_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM entry_slips WHERE entry_slips.id = entry_slip_items.slip_id AND (entry_slips.user_id = auth.uid() OR auth_user_role() = 'admin'))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM entry_slips WHERE entry_slips.id = entry_slip_items.slip_id AND (entry_slips.user_id = auth.uid() OR auth_user_role() = 'admin'))
  );

-- entry_slips
DROP POLICY IF EXISTS "delete_entry_slips" ON entry_slips;
CREATE POLICY "delete_entry_slips" ON entry_slips FOR DELETE
  TO authenticated USING (auth.uid() = user_id OR auth_user_role() = 'admin');

DROP POLICY IF EXISTS "update_entry_slips" ON entry_slips;
CREATE POLICY "update_entry_slips" ON entry_slips FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR auth_user_role() = 'admin');

-- equipment
DROP POLICY IF EXISTS "delete_equipment" ON equipment;
CREATE POLICY "delete_equipment" ON equipment FOR DELETE
  TO authenticated USING (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "insert_equipment" ON equipment;
CREATE POLICY "insert_equipment" ON equipment FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id AND auth_user_role() = ANY(ARRAY['admin', 'maintenancier']));

DROP POLICY IF EXISTS "select_equipment" ON equipment;
CREATE POLICY "select_equipment" ON equipment FOR SELECT
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'maintenancier', 'stock']));

DROP POLICY IF EXISTS "update_equipment" ON equipment;
CREATE POLICY "update_equipment" ON equipment FOR UPDATE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'maintenancier']));

-- fne_invoices
DROP POLICY IF EXISTS "insert_fne_invoices_admin_commercial" ON fne_invoices;
CREATE POLICY "insert_fne_invoices_admin_commercial" ON fne_invoices FOR INSERT
  TO authenticated WITH CHECK (auth_user_role() = ANY(ARRAY['admin', 'commercial']));

DROP POLICY IF EXISTS "update_fne_invoices_admin" ON fne_invoices;
CREATE POLICY "update_fne_invoices_admin" ON fne_invoices FOR UPDATE
  TO authenticated
  USING (auth_user_role() = 'admin')
  WITH CHECK (auth_user_role() = 'admin');

-- fne_settings
DROP POLICY IF EXISTS "insert_fne_settings_admin" ON fne_settings;
CREATE POLICY "insert_fne_settings_admin" ON fne_settings FOR INSERT
  TO authenticated WITH CHECK (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "update_fne_settings_admin" ON fne_settings;
CREATE POLICY "update_fne_settings_admin" ON fne_settings FOR UPDATE
  TO authenticated
  USING (auth_user_role() = 'admin')
  WITH CHECK (auth_user_role() = 'admin');

-- livreurs
DROP POLICY IF EXISTS "delete_livreurs_admin_only" ON livreurs;
CREATE POLICY "delete_livreurs_admin_only" ON livreurs FOR DELETE
  TO authenticated USING (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "insert_livreurs_admin_only" ON livreurs;
CREATE POLICY "insert_livreurs_admin_only" ON livreurs FOR INSERT
  TO authenticated WITH CHECK (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "update_livreurs_admin_only" ON livreurs;
CREATE POLICY "update_livreurs_admin_only" ON livreurs FOR UPDATE
  TO authenticated
  USING (auth_user_role() = 'admin')
  WITH CHECK (auth_user_role() = 'admin');

-- maintenance_orders
DROP POLICY IF EXISTS "delete_mo" ON maintenance_orders;
CREATE POLICY "delete_mo" ON maintenance_orders FOR DELETE
  TO authenticated USING (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "insert_mo" ON maintenance_orders;
CREATE POLICY "insert_mo" ON maintenance_orders FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id AND auth_user_role() = ANY(ARRAY['admin', 'maintenancier']));

DROP POLICY IF EXISTS "select_mo" ON maintenance_orders;
CREATE POLICY "select_mo" ON maintenance_orders FOR SELECT
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'maintenancier', 'stock']));

DROP POLICY IF EXISTS "update_mo" ON maintenance_orders;
CREATE POLICY "update_mo" ON maintenance_orders FOR UPDATE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'maintenancier']));

-- maintenance_parts_used
DROP POLICY IF EXISTS "delete_mpu" ON maintenance_parts_used;
CREATE POLICY "delete_mpu" ON maintenance_parts_used FOR DELETE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'maintenancier']));

DROP POLICY IF EXISTS "insert_mpu" ON maintenance_parts_used;
CREATE POLICY "insert_mpu" ON maintenance_parts_used FOR INSERT
  TO authenticated WITH CHECK (auth_user_role() = ANY(ARRAY['admin', 'maintenancier']));

DROP POLICY IF EXISTS "select_mpu" ON maintenance_parts_used;
CREATE POLICY "select_mpu" ON maintenance_parts_used FOR SELECT
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'maintenancier', 'stock']));

DROP POLICY IF EXISTS "update_mpu" ON maintenance_parts_used;
CREATE POLICY "update_mpu" ON maintenance_parts_used FOR UPDATE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'maintenancier']));

-- material_requests
DROP POLICY IF EXISTS "delete_material_requests" ON material_requests;
CREATE POLICY "delete_material_requests" ON material_requests FOR DELETE
  TO authenticated USING (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "insert_material_requests" ON material_requests;
CREATE POLICY "insert_material_requests" ON material_requests FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id AND auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production']));

DROP POLICY IF EXISTS "select_material_requests" ON material_requests;
CREATE POLICY "select_material_requests" ON material_requests FOR SELECT
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production', 'stock']));

DROP POLICY IF EXISTS "update_material_requests" ON material_requests;
CREATE POLICY "update_material_requests" ON material_requests FOR UPDATE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'stock', 'technicien']));

-- order_items
DROP POLICY IF EXISTS "select_order_items" ON order_items;
CREATE POLICY "select_order_items" ON order_items FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM orders o WHERE o.id = order_items.order_id AND (
      auth_user_role() = ANY(ARRAY['admin', 'stock', 'viewer'])
      OR EXISTS (SELECT 1 FROM commercials WHERE commercials.auth_user_id = auth.uid() AND commercials.id = o.commercial_id)
    ))
  );

-- orders
DROP POLICY IF EXISTS "select_orders" ON orders;
CREATE POLICY "select_orders" ON orders FOR SELECT
  TO authenticated USING (
    auth_user_role() = ANY(ARRAY['admin', 'stock', 'viewer'])
    OR EXISTS (SELECT 1 FROM commercials WHERE commercials.auth_user_id = auth.uid() AND commercials.id = orders.commercial_id)
  );

DROP POLICY IF EXISTS "update_own_orders" ON orders;
CREATE POLICY "update_own_orders" ON orders FOR UPDATE
  TO authenticated
  USING (
    auth_user_role() = ANY(ARRAY['admin', 'stock'])
    OR EXISTS (SELECT 1 FROM commercials WHERE commercials.auth_user_id = auth.uid() AND commercials.id = orders.commercial_id)
  )
  WITH CHECK (
    auth_user_role() = ANY(ARRAY['admin', 'stock'])
    OR EXISTS (SELECT 1 FROM commercials WHERE commercials.auth_user_id = auth.uid() AND commercials.id = orders.commercial_id)
  );

-- production_order_materials
DROP POLICY IF EXISTS "delete_pom" ON production_order_materials;
CREATE POLICY "delete_pom" ON production_order_materials FOR DELETE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production']));

DROP POLICY IF EXISTS "insert_pom" ON production_order_materials;
CREATE POLICY "insert_pom" ON production_order_materials FOR INSERT
  TO authenticated WITH CHECK (auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production']));

DROP POLICY IF EXISTS "select_pom" ON production_order_materials;
CREATE POLICY "select_pom" ON production_order_materials FOR SELECT
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production', 'stock']));

DROP POLICY IF EXISTS "update_pom" ON production_order_materials;
CREATE POLICY "update_pom" ON production_order_materials FOR UPDATE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production']));

-- production_order_products
DROP POLICY IF EXISTS "delete_pop" ON production_order_products;
CREATE POLICY "delete_pop" ON production_order_products FOR DELETE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien']));

DROP POLICY IF EXISTS "insert_pop" ON production_order_products;
CREATE POLICY "insert_pop" ON production_order_products FOR INSERT
  TO authenticated WITH CHECK (auth_user_role() = ANY(ARRAY['admin', 'technicien']));

DROP POLICY IF EXISTS "select_pop" ON production_order_products;
CREATE POLICY "select_pop" ON production_order_products FOR SELECT
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production', 'stock']));

DROP POLICY IF EXISTS "update_pop" ON production_order_products;
CREATE POLICY "update_pop" ON production_order_products FOR UPDATE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien']));

-- production_orders
DROP POLICY IF EXISTS "delete_production_orders" ON production_orders;
CREATE POLICY "delete_production_orders" ON production_orders FOR DELETE
  TO authenticated USING (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "insert_production_orders" ON production_orders;
CREATE POLICY "insert_production_orders" ON production_orders FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id AND auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production']));

DROP POLICY IF EXISTS "select_production_orders" ON production_orders;
CREATE POLICY "select_production_orders" ON production_orders FOR SELECT
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production', 'stock']));

DROP POLICY IF EXISTS "update_production_orders" ON production_orders;
CREATE POLICY "update_production_orders" ON production_orders FOR UPDATE
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production']));

-- production_reports
DROP POLICY IF EXISTS "delete_production_reports" ON production_reports;
CREATE POLICY "delete_production_reports" ON production_reports FOR DELETE
  TO authenticated USING (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "insert_production_reports" ON production_reports;
CREATE POLICY "insert_production_reports" ON production_reports FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id AND auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production']));

DROP POLICY IF EXISTS "select_production_reports" ON production_reports;
CREATE POLICY "select_production_reports" ON production_reports FOR SELECT
  TO authenticated USING (auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production', 'stock']));

DROP POLICY IF EXISTS "update_own_production_reports" ON production_reports;
CREATE POLICY "update_own_production_reports" ON production_reports FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production']))
  WITH CHECK (auth.uid() = user_id AND auth_user_role() = ANY(ARRAY['admin', 'technicien', 'agent_production']));

DROP POLICY IF EXISTS "validate_production_reports" ON production_reports;
CREATE POLICY "validate_production_reports" ON production_reports FOR UPDATE
  TO authenticated
  USING (auth_user_role() = ANY(ARRAY['admin', 'stock']))
  WITH CHECK (auth_user_role() = ANY(ARRAY['admin', 'stock']));

-- products
DROP POLICY IF EXISTS "delete_own_products" ON products;
CREATE POLICY "delete_own_products" ON products FOR DELETE
  TO authenticated USING (auth.uid() = user_id OR auth_user_role() = 'admin');

DROP POLICY IF EXISTS "update_own_products" ON products;
CREATE POLICY "update_own_products" ON products FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR auth_user_role() = 'admin');

-- stock
DROP POLICY IF EXISTS "insert_own_stock" ON stock;
CREATE POLICY "insert_own_stock" ON stock FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id OR auth_user_role() = ANY(ARRAY['admin', 'stock']));

DROP POLICY IF EXISTS "update_own_stock" ON stock;
CREATE POLICY "update_own_stock" ON stock FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = ANY(ARRAY['admin', 'stock']))
  WITH CHECK (auth.uid() = user_id OR auth_user_role() = ANY(ARRAY['admin', 'stock']));

-- Step 4: Update guard_order_delivering_status() to accept assistante_direction
CREATE OR REPLACE FUNCTION guard_order_delivering_status()
RETURNS TRIGGER AS $$
DECLARE
  caller_role TEXT;
BEGIN
  IF NEW.status = 'delivering' AND (OLD.status IS NULL OR OLD.status <> 'delivering') THEN
    SELECT role INTO caller_role FROM user_profiles WHERE id = auth.uid();
    IF caller_role IS DISTINCT FROM 'admin' AND caller_role IS DISTINCT FROM 'assistante_direction' THEN
      RAISE EXCEPTION 'Seul un administrateur peut mettre une commande en livraison.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;