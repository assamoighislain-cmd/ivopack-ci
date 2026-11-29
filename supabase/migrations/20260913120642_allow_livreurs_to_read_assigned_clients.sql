-- Livreurs need to read client details (name, phone, address, GPS) for orders
-- assigned to them. Without this policy the nested `clients(...)` join in
-- LivreurOrders returns null for every field.
DROP POLICY IF EXISTS "select_clients_for_assigned_livreurs" ON clients;
CREATE POLICY "select_clients_for_assigned_livreurs" ON clients FOR SELECT
  TO authenticated USING (
    EXISTS (
      SELECT 1 FROM orders o
      JOIN livreurs l ON l.id = o.livreur_id
      WHERE o.client_id = clients.id
        AND l.auth_user_id = auth.uid()
    )
  );