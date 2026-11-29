-- Élargir la politique UPDATE sur orders pour que les commerciaux puissent assigner un livreur
DROP POLICY IF EXISTS "update_own_orders" ON orders;

CREATE POLICY "update_own_orders" ON orders FOR UPDATE
  TO authenticated
  USING (
    (auth.uid() = user_id)
    OR (EXISTS (
      SELECT 1 FROM commercials
      WHERE commercials.auth_user_id = auth.uid()
        AND commercials.id = orders.commercial_id
    ))
  )
  WITH CHECK (
    (auth.uid() = user_id)
    OR (EXISTS (
      SELECT 1 FROM commercials
      WHERE commercials.auth_user_id = auth.uid()
        AND commercials.id = orders.commercial_id
    ))
  );
