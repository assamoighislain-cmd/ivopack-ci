-- Link delivery slips to orders so "Mettre en livraison" can auto-generate a bon de sortie
ALTER TABLE delivery_slips ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES orders(id) ON DELETE SET NULL;

-- Allow querying delivery slips by order_id
CREATE INDEX IF NOT EXISTS idx_delivery_slips_order_id ON delivery_slips(order_id);

-- Allow admins / assistante_direction to insert delivery slips for any user (needed for auto-generation)
DROP POLICY IF EXISTS "insert_delivery_slips" ON delivery_slips;
CREATE POLICY "insert_delivery_slips" ON delivery_slips FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id OR EXISTS (
    SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin', 'assistante_direction')
  ));
