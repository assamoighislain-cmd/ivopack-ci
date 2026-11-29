/*
# Restriction d'accès par commercial (RLS)

## Objectif
Un commercial ne doit voir que :
- Les clients dont il est le commercial attitré (commercial_id = son id dans la table commercials)
- Les commandes dont il est le commercial attitré
Les admins, stock et viewers continuent de tout voir.

## Tables modifiées

### clients
- SELECT : admin/stock/viewer voient tout ; commercial voit uniquement ses clients assignés
- UPDATE  : admin, créateur OU commercial assigné peuvent modifier
- DELETE  : admin, créateur OU commercial assigné peuvent supprimer

### orders
- SELECT : admin/stock/viewer voient tout ; commercial voit uniquement ses commandes

### order_items
- SELECT : accessible si la commande parente est accessible par l'utilisateur

## Notes
- Le lien entre un utilisateur auth et un commercial est : commercials.auth_user_id = auth.uid()
- Un commercial sans enregistrement dans la table commercials (auth_user_id non renseigné)
  ne verra aucun client ni commande — c'est le comportement attendu.
*/

-- ────────────────────────────────────────────────────
-- CLIENTS
-- ────────────────────────────────────────────────────

DROP POLICY IF EXISTS "select_clients" ON clients;
CREATE POLICY "select_clients" ON clients FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin', 'stock', 'viewer'))
  OR EXISTS (SELECT 1 FROM commercials WHERE auth_user_id = auth.uid() AND id = clients.commercial_id)
);

DROP POLICY IF EXISTS "update_own_clients" ON clients;
CREATE POLICY "update_own_clients" ON clients FOR UPDATE TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  OR EXISTS (SELECT 1 FROM commercials WHERE auth_user_id = auth.uid() AND id = clients.commercial_id)
)
WITH CHECK (
  auth.uid() = user_id
  OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  OR EXISTS (SELECT 1 FROM commercials WHERE auth_user_id = auth.uid() AND id = clients.commercial_id)
);

DROP POLICY IF EXISTS "delete_own_clients" ON clients;
CREATE POLICY "delete_own_clients" ON clients FOR DELETE TO authenticated USING (
  auth.uid() = user_id
  OR EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role = 'admin')
  OR EXISTS (SELECT 1 FROM commercials WHERE auth_user_id = auth.uid() AND id = clients.commercial_id)
);

-- ────────────────────────────────────────────────────
-- ORDERS
-- ────────────────────────────────────────────────────

DROP POLICY IF EXISTS "select_orders" ON orders;
CREATE POLICY "select_orders" ON orders FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin', 'stock', 'viewer'))
  OR EXISTS (SELECT 1 FROM commercials WHERE auth_user_id = auth.uid() AND id = orders.commercial_id)
);

-- ────────────────────────────────────────────────────
-- ORDER ITEMS (accessibles si la commande l'est)
-- ────────────────────────────────────────────────────

DROP POLICY IF EXISTS "select_order_items" ON order_items;
CREATE POLICY "select_order_items" ON order_items FOR SELECT TO authenticated USING (
  EXISTS (
    SELECT 1 FROM orders o
    WHERE o.id = order_items.order_id
    AND (
      EXISTS (SELECT 1 FROM user_profiles WHERE id = auth.uid() AND role IN ('admin', 'stock', 'viewer'))
      OR EXISTS (SELECT 1 FROM commercials WHERE auth_user_id = auth.uid() AND id = o.commercial_id)
    )
  )
);
