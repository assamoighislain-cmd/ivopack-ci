-- Sequence for auto-incrementing bon de sortie references
CREATE SEQUENCE IF NOT EXISTS delivery_slip_seq START 1;

-- Bons de sortie (exit vouchers)
CREATE TABLE delivery_slips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  destination TEXT,
  motif TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Auto-set reference on insert via trigger
CREATE OR REPLACE FUNCTION set_delivery_slip_reference()
RETURNS TRIGGER AS $$
BEGIN
  NEW.reference := 'BS-' || LPAD(nextval('delivery_slip_seq')::TEXT, 4, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER before_insert_delivery_slip
  BEFORE INSERT ON delivery_slips
  FOR EACH ROW EXECUTE FUNCTION set_delivery_slip_reference();

ALTER TABLE delivery_slips ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_slips ADD CONSTRAINT delivery_slips_reference_unique UNIQUE (reference);

CREATE POLICY "select_delivery_slips" ON delivery_slips FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_delivery_slips" ON delivery_slips FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "update_delivery_slips" ON delivery_slips FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "delete_delivery_slips" ON delivery_slips FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));

-- Line items of each bon de sortie
CREATE TABLE delivery_slip_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slip_id UUID REFERENCES delivery_slips(id) ON DELETE CASCADE NOT NULL,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  volume TEXT NOT NULL,
  quantity INTEGER NOT NULL
);

ALTER TABLE delivery_slip_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_delivery_slip_items" ON delivery_slip_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_delivery_slip_items" ON delivery_slip_items FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "delete_delivery_slip_items" ON delivery_slip_items FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM delivery_slips
    WHERE id = delivery_slip_items.slip_id
    AND (user_id = auth.uid() OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
  ));

-- Link stock movements back to the bon de sortie that created them
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS slip_id UUID REFERENCES delivery_slips(id) ON DELETE SET NULL;

-- Allow admin/stock roles to update any stock row (needed for multi-user bon de sortie creation)
DROP POLICY IF EXISTS "update_own_stock" ON stock;
CREATE POLICY "update_own_stock" ON stock FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin', 'stock')))
  WITH CHECK (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin', 'stock')));

DROP POLICY IF EXISTS "insert_own_stock" ON stock;
CREATE POLICY "insert_own_stock" ON stock FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin', 'stock')));

CREATE INDEX idx_delivery_slips_created_at ON delivery_slips(created_at);
CREATE INDEX idx_delivery_slip_items_slip_id ON delivery_slip_items(slip_id);
CREATE INDEX idx_stock_movements_slip_id ON stock_movements(slip_id);
