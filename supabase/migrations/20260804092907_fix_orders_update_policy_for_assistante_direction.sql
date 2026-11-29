/*
# Fix: allow assistante_direction to update orders (including livreur assignment)

The trigger `guard_order_livreur_assignment` already permits admin and
assistante_direction to change livreur_id, but the RLS UPDATE policy
`update_own_orders` only listed admin and stock. This caused an RLS
denial for assistante_direction users when confirming a livreur assignment.

We drop and recreate the policy to add 'assistante_direction' to the
allowed roles.
*/

DROP POLICY IF EXISTS update_own_orders ON orders;

CREATE POLICY update_own_orders ON orders FOR UPDATE
  TO authenticated
  USING (
    auth_user_role() = ANY (ARRAY['admin'::text, 'stock'::text, 'assistante_direction'::text])
    OR (
      EXISTS (
        SELECT 1 FROM commercials
        WHERE commercials.auth_user_id = auth.uid()
          AND commercials.id = orders.commercial_id
      )
    )
  )
  WITH CHECK (
    auth_user_role() = ANY (ARRAY['admin'::text, 'stock'::text, 'assistante_direction'::text])
    OR (
      EXISTS (
        SELECT 1 FROM commercials
        WHERE commercials.auth_user_id = auth.uid()
          AND commercials.id = orders.commercial_id
      )
    )
  );
