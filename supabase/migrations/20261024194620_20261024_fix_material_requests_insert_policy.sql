/*
# Fix material_requests INSERT policy

## Problème
La politique INSERT sur `material_requests` ne permettait qu'au rôle `technicien`
d'insérer des demandes. Les rôles `admin`, `stock` et `agent_production` ne pouvaient
pas soumettre de besoins, ce qui rendait le bouton "Envoyer" silencieusement inopérant.

## Correction
La politique `insert_material_requests` est remplacée pour autoriser l'insertion
aux rôles : admin, technicien, stock, agent_production.
La contrainte `auth.uid() = user_id` est conservée.
*/

DROP POLICY IF EXISTS "insert_material_requests" ON material_requests;

CREATE POLICY "insert_material_requests"
ON material_requests FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM user_profiles up
    WHERE up.id = auth.uid()
    AND up.role = ANY (ARRAY['admin'::text, 'technicien'::text, 'stock'::text, 'agent_production'::text])
  )
);
