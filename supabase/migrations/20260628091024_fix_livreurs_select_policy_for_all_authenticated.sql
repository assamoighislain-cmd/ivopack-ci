-- Ouvrir la lecture des livreurs à tous les utilisateurs authentifiés
-- (un commercial doit pouvoir voir les livreurs pour assigner une commande)
DROP POLICY IF EXISTS "select_own_livreurs" ON livreurs;

CREATE POLICY "select_livreurs" ON livreurs FOR SELECT
  TO authenticated
  USING (true);
