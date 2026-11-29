-- Fix: delivery_slip_items INSERT should verify slip ownership
DROP POLICY IF EXISTS "insert_delivery_slip_items" ON delivery_slip_items;
CREATE POLICY "insert_delivery_slip_items" ON delivery_slip_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM delivery_slips
      WHERE id = delivery_slip_items.slip_id
        AND (user_id = auth.uid()
             OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
    )
  );

-- Add missing UPDATE policy for delivery_slip_items
CREATE POLICY "update_delivery_slip_items" ON delivery_slip_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM delivery_slips
      WHERE id = delivery_slip_items.slip_id
        AND (user_id = auth.uid()
             OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM delivery_slips
      WHERE id = delivery_slip_items.slip_id
        AND (user_id = auth.uid()
             OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
    )
  );

-- Fix: entry_slip_items INSERT should verify slip ownership
DROP POLICY IF EXISTS "insert_entry_slip_items" ON entry_slip_items;
CREATE POLICY "insert_entry_slip_items" ON entry_slip_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM entry_slips
      WHERE id = entry_slip_items.slip_id
        AND (user_id = auth.uid()
             OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
    )
  );

-- Add missing UPDATE policy for entry_slip_items
CREATE POLICY "update_entry_slip_items" ON entry_slip_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM entry_slips
      WHERE id = entry_slip_items.slip_id
        AND (user_id = auth.uid()
             OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM entry_slips
      WHERE id = entry_slip_items.slip_id
        AND (user_id = auth.uid()
             OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin'))
    )
  );
