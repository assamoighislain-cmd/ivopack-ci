-- Produits finis à réaliser dans un ordre de fabrication (plusieurs par OF)
CREATE TABLE production_order_products (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         UUID REFERENCES production_orders(id) ON DELETE CASCADE NOT NULL,
  product_id       UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name     TEXT NOT NULL,
  volume           TEXT NOT NULL DEFAULT '',
  quantity_planned INTEGER NOT NULL CHECK (quantity_planned > 0),
  created_at       TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE production_order_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_pop" ON production_order_products FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_pop" ON production_order_products FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien')));
CREATE POLICY "update_pop" ON production_order_products FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien')));
CREATE POLICY "delete_pop" ON production_order_products FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin','technicien')));

-- Rename product_name to title on production_orders to reflect its new role as order label
ALTER TABLE production_orders RENAME COLUMN product_name TO title;
