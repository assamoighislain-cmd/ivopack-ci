/*
# Add bom_type to product_bom — separate order vs production nomenclatures

## Context
Products currently have a single nomenclature (product_bom) that mixes all materials.
The app needs TWO distinct nomenclatures per finished product:
  - "order" nomenclature: fermetures/closures — used when creating delivery slips (bons de sortie) for customer orders
  - "production" nomenclature: preforms + production materials — used in production orders (OF)

## Changes
1. New column: `product_bom.bom_type` (text, NOT NULL, default 'production')
   - Values: 'order' (fermetures/closures for delivery slips) or 'production' (preforms/materials for OF)
2. Existing rows default to 'production' (current behavior) — no data loss
3. Added a CHECK constraint to ensure only valid values
4. Added an index on (product_id, bom_type) for faster lookups

## Security
No RLS policy changes — existing policies on product_bom remain unchanged.
*/

-- Add bom_type column, defaulting existing rows to 'production' (current behavior)
ALTER TABLE product_bom
  ADD COLUMN IF NOT EXISTS bom_type text NOT NULL DEFAULT 'production';

-- Ensure only valid values
ALTER TABLE product_bom
  DROP CONSTRAINT IF EXISTS product_bom_bom_type_check;
ALTER TABLE product_bom
  ADD CONSTRAINT product_bom_bom_type_check
  CHECK (bom_type IN ('order', 'production'));

-- Index for faster lookups by product + type
CREATE INDEX IF NOT EXISTS idx_product_bom_product_type
  ON product_bom (product_id, bom_type);
