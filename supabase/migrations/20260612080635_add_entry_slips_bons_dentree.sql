-- Sequence for auto-incrementing bon d'entrée references
CREATE SEQUENCE IF NOT EXISTS entry_slip_seq START 1;

-- Bons d'entrée (entry vouchers)
CREATE TABLE entry_slips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  source TEXT,
  motif TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION set_entry_slip_reference()
RETURNS TRIGGER AS $$
BEGIN
  NEW.reference := 'BE-' || LPAD(nextval('entry_slip_seq')::TEXT, 4, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER before_insert_entry_slip
  BEFORE INSERT ON entry_slips
  FOR EACH ROW EXECUTE FUNCTION set_entry_slip_reference();

ALTER TABLE entry_slips ENABLE ROW LEVEL SECURITY;
ALTER TABLE entry_slips ADD CONSTRAINT entry_slips_reference_unique UNIQUE (reference);

CREATE POLICY "select_entry_slips" ON entry_slips FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_entry_slips" ON entry_slips FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "update_entry_slips" ON entry_slips FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
  WITH CHECK (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "delete_entry_slips" ON entry_slips FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'));

-- Line items of each bon d'entrée
CREATE TABLE entry_slip_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slip_id UUID REFERENCES entry_slips(id) ON DELETE CASCADE NOT NULL,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  volume TEXT NOT NULL,
  quantity INTEGER NOT NULL
);

ALTER TABLE entry_slip_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "select_entry_slip_items" ON entry_slip_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_entry_slip_items" ON entry_slip_items FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "delete_entry_slip_items" ON entry_slip_items FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM entry_slips
    WHERE id = entry_slip_items.slip_id
    AND (user_id = auth.uid() OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
  ));

-- Link stock movements back to the bon d'entrée that created them
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS entry_slip_id UUID REFERENCES entry_slips(id) ON DELETE SET NULL;

CREATE INDEX idx_entry_slips_created_at ON entry_slips(created_at);
CREATE INDEX idx_entry_slip_items_slip_id ON entry_slip_items(slip_id);
CREATE INDEX idx_stock_movements_entry_slip_id ON stock_movements(entry_slip_id);
