-- Aligner la politique UPDATE orders sur la politique SELECT :
-- les admins/stock peuvent mettre à jour toutes les commandes,
-- les commerciaux seulement les leurs.
DROP POLICY IF EXISTS "update_own_orders" ON orders;

CREATE POLICY "update_own_orders" ON orders FOR UPDATE
  TO authenticated
  USING (
    (EXISTS (
      SELECT 1 FROM user_profiles
      WHERE user_profiles.id = auth.uid()
        AND user_profiles.role IN ('admin', 'stock')
    ))
    OR (EXISTS (
      SELECT 1 FROM commercials
      WHERE commercials.auth_user_id = auth.uid()
        AND commercials.id = orders.commercial_id
    ))
  )
  WITH CHECK (
    (EXISTS (
      SELECT 1 FROM user_profiles
      WHERE user_profiles.id = auth.uid()
        AND user_profiles.role IN ('admin', 'stock')
    ))
    OR (EXISTS (
      SELECT 1 FROM commercials
      WHERE commercials.auth_user_id = auth.uid()
        AND commercials.id = orders.commercial_id
    ))
  );
