-- Add validation status to delivery slips: stock is decremented only when the stock manager validates the slip
ALTER TABLE delivery_slips ADD COLUMN IF NOT EXISTS validated BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE delivery_slips ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ;
ALTER TABLE delivery_slips ADD COLUMN IF NOT EXISTS validated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Allow admins / stock / assistante_direction to validate any delivery slip
DROP POLICY IF EXISTS "update_delivery_slips" ON delivery_slips;
CREATE POLICY "update_delivery_slips" ON delivery_slips FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin', 'stock', 'assistante_direction')))
  WITH CHECK (auth.uid() = user_id OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin', 'stock', 'assistante_direction')));
