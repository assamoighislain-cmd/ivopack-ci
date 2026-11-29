/*
# Create product_categories table for dynamic category management

1. New Tables
- `product_categories`
  - `id` (uuid, primary key)
  - `user_id` (uuid, nullable — null for system categories, auth.uid() for user-created ones)
  - `key` (text, not null unique — machine-readable key used in products.category)
  - `label` (text, not null — human-readable label)
  - `color` (text — Tailwind text color class)
  - `bg` (text — Tailwind background class)
  - `dot` (text — Tailwind dot color class)
  - `sort_order` (integer — display order)
  - `is_system` (boolean — true for the 5 original built-in categories; prevents deletion)
  - `created_at` (timestamptz)

2. Seed data
- Inserts the 5 existing categories marked as is_system = true with user_id = null.

3. Schema changes to products table
- Drops the CHECK constraint `products_category_check` so new categories are accepted.
- Adds a foreign key from products.category to product_categories.key (ON DELETE RESTRICT).

4. Security
- RLS enabled. All authenticated users can read all categories (shared catalog).
- Only the owner can insert/update/delete their own categories; admins can manage any.
*/

CREATE TABLE IF NOT EXISTS product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  key text NOT NULL UNIQUE,
  label text NOT NULL,
  color text NOT NULL DEFAULT 'text-slate-700',
  bg text NOT NULL DEFAULT 'bg-slate-100',
  dot text NOT NULL DEFAULT 'bg-slate-400',
  sort_order integer NOT NULL DEFAULT 0,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_product_categories" ON product_categories;
CREATE POLICY "select_product_categories"
  ON product_categories FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "insert_own_product_categories" ON product_categories;
CREATE POLICY "insert_own_product_categories"
  ON product_categories FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_product_categories" ON product_categories;
CREATE POLICY "update_own_product_categories"
  ON product_categories FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = 'admin')
  WITH CHECK (auth.uid() = user_id OR auth_user_role() = 'admin');

DROP POLICY IF EXISTS "delete_own_product_categories" ON product_categories;
CREATE POLICY "delete_own_product_categories"
  ON product_categories FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id OR auth_user_role() = 'admin');

-- Seed the 5 existing categories as system categories (user_id = null)
INSERT INTO product_categories (key, label, color, bg, dot, sort_order, is_system, user_id)
VALUES
  ('produit_fini',     'Produit fini',       'text-primary-700', 'bg-primary-50',  'bg-primary-500', 1, true, null),
  ('matiere_premiere', 'Matière première',  'text-amber-700',   'bg-amber-50',    'bg-amber-500',   2, true, null),
  ('emballage',        'Emballage',          'text-teal-700',    'bg-teal-50',     'bg-teal-500',    3, true, null),
  ('piece_rechange',   'Pièce de rechange',  'text-orange-700',  'bg-orange-50',   'bg-orange-500',  4, true, null),
  ('autre',            'Autre',              'text-slate-700',   'bg-slate-100',   'bg-slate-400',   5, true, null)
ON CONFLICT (key) DO NOTHING;

-- Drop the old CHECK constraint so new categories are accepted
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_category_check;

-- Add a foreign key so products.category must reference a valid product_categories.key
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_category_fkey' AND conrelid = 'products'::regclass
  ) THEN
    ALTER TABLE products
      ADD CONSTRAINT products_category_fkey
      FOREIGN KEY (category) REFERENCES product_categories(key) ON DELETE RESTRICT;
  END IF;
END $$;
