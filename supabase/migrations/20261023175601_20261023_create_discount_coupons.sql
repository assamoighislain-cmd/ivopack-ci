/*
# Bons de réduction (discount coupons)

## Objectif
Créer une fonctionnalité de bons de réduction en pourcentage, gérée exclusivement
par les administrateurs, avec date de validité et assignation aux clients.

## 1. Nouvelles tables

### `discount_coupons`
Stocke les bons de réduction créés par l'administrateur.
- `id` (uuid, PK)
- `user_id` (uuid, NOT NULL, DEFAULT auth.uid()) — admin créateur
- `code` (text, UNIQUE, NOT NULL) — code unique du bon (ex: PROMO10)
- `label` (text, NOT NULL) — libellé descriptif
- `percentage` (numeric, NOT NULL, CHECK 0 < percentage <= 100) — pourcentage de réduction
- `valid_from` (date, NOT NULL) — date de début de validité
- `valid_until` (date, NOT NULL) — date de fin de validité
- `max_uses` (integer, NULL = illimité) — nombre maximal d'utilisations globales
- `used_count` (integer, NOT NULL DEFAULT 0) — compteur d'utilisations
- `notes` (text, NULL) — remarques
- `active` (boolean, NOT NULL DEFAULT true) — bon actif/désactivé manuellement
- `created_at` (timestamptz, DEFAULT now())
- `updated_at` (timestamptz, DEFAULT now())

### `discount_coupon_assignments`
Lie un bon à un client (assignation par l'admin).
- `id` (uuid, PK)
- `coupon_id` (uuid, FK -> discount_coupons.id ON DELETE CASCADE)
- `client_id` (uuid, FK -> clients.id ON DELETE CASCADE)
- `assigned_by` (uuid, NOT NULL, DEFAULT auth.uid()) — admin qui assigne
- `assigned_at` (timestamptz, DEFAULT now())
- `used_at` (timestamptz, NULL) — date d'utilisation (NULL = non utilisé)
- `order_id` (uuid, NULL, FK -> orders.id ON DELETE SET NULL) — commande où le bon a été utilisé
- UNIQUE (coupon_id, client_id) — un client ne peut être assigné qu'une fois à un même bon

## 2. Sécurité (RLS)

### discount_coupons
- RLS activée.
- GRANT SELECT à `authenticated` (les commerciaux/livreurs peuvent voir les bons existants
  pour les appliquer, mais seul l'admin crée/modifie/supprime).
- GRANT INSERT, UPDATE, DELETE à `authenticated` (mais les policies restreignent à l'admin).
- SELECT policy: `authenticated` peut lire tous les bons (visibilité nécessaire pour l'application
  lors des commandes).
- INSERT/UPDATE/DELETE policies: restreintes à l'admin via `auth_user_role() = 'admin'`.

### discount_coupon_assignments
- RLS activée.
- GRANT SELECT à `authenticated` (commerciaux/livreurs voient les assignations de leurs clients).
- GRANT INSERT, DELETE à `authenticated` (mais policy restreint à l'admin).
- SELECT policy: `authenticated` peut lire les assignations.
- INSERT/DELETE policies: restreintes à l'admin.

## 3. Index
- Index sur `discount_coupon_assignments.client_id` (recherche par client).
- Index sur `discount_coupon_assignments.coupon_id` (recherche par bon).
- Index sur `discount_coupons.code` (déjà unique, mais explicite).

## 4. Notes importantes
1. `auth_user_role()` est une fonction volatile existante qui renvoie le rôle de l'utilisateur courant.
2. Les policies admin utilisent `auth_user_role() = 'admin'` pour restreindre la création/modification.
3. Le `DEFAULT auth.uid()` sur `user_id` et `assigned_by` permet les inserts sans préciser l'auteur.
4. La contrainte CHECK sur `percentage` garantit une valeur cohérente (1 à 100).
*/

CREATE TABLE IF NOT EXISTS discount_coupons (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  code        text UNIQUE NOT NULL,
  label       text NOT NULL,
  percentage  numeric NOT NULL CHECK (percentage > 0 AND percentage <= 100),
  valid_from  date NOT NULL,
  valid_until date NOT NULL,
  max_uses    integer,
  used_count  integer NOT NULL DEFAULT 0,
  notes       text,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE discount_coupons ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON discount_coupons TO authenticated;

DROP POLICY IF EXISTS "select_discount_coupons" ON discount_coupons;
CREATE POLICY "select_discount_coupons"
ON discount_coupons FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_discount_coupons_admin" ON discount_coupons;
CREATE POLICY "insert_discount_coupons_admin"
ON discount_coupons FOR INSERT
TO authenticated WITH CHECK (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "update_discount_coupons_admin" ON discount_coupons;
CREATE POLICY "update_discount_coupons_admin"
ON discount_coupons FOR UPDATE
TO authenticated USING (auth_user_role() = 'admin') WITH CHECK (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "delete_discount_coupons_admin" ON discount_coupons;
CREATE POLICY "delete_discount_coupons_admin"
ON discount_coupons FOR DELETE
TO authenticated USING (auth_user_role() = 'admin');

CREATE TABLE IF NOT EXISTS discount_coupon_assignments (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id    uuid NOT NULL REFERENCES discount_coupons(id) ON DELETE CASCADE,
  client_id    uuid NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  assigned_by  uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_at  timestamptz NOT NULL DEFAULT now(),
  used_at      timestamptz,
  order_id     uuid REFERENCES orders(id) ON DELETE SET NULL,
  UNIQUE (coupon_id, client_id)
);

ALTER TABLE discount_coupon_assignments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON discount_coupon_assignments TO authenticated;

DROP POLICY IF EXISTS "select_coupon_assignments" ON discount_coupon_assignments;
CREATE POLICY "select_coupon_assignments"
ON discount_coupon_assignments FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_coupon_assignments_admin" ON discount_coupon_assignments;
CREATE POLICY "insert_coupon_assignments_admin"
ON discount_coupon_assignments FOR INSERT
TO authenticated WITH CHECK (auth_user_role() = 'admin');

DROP POLICY IF EXISTS "delete_coupon_assignments_admin" ON discount_coupon_assignments;
CREATE POLICY "delete_coupon_assignments_admin"
ON discount_coupon_assignments FOR DELETE
TO authenticated USING (auth_user_role() = 'admin');

CREATE INDEX IF NOT EXISTS idx_coupon_assignments_client_id ON discount_coupon_assignments(client_id);
CREATE INDEX IF NOT EXISTS idx_coupon_assignments_coupon_id ON discount_coupon_assignments(coupon_id);
