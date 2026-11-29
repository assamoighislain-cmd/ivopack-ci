/*
# Fix BS-0649: slip quantity 3 (packs) should be 360 (bottles = 3 × 120)
  This slip was missed by the batch correction because it was created after the migration.
*/

-- Fix delivery_slip_items
UPDATE delivery_slip_items
SET quantity = 360
WHERE id = '4c92738b-5ab4-4e75-bec6-7dad4b9a6088';

-- Fix stock_movements
UPDATE stock_movements
SET quantity = 360
WHERE id = '2e100189-2c33-4fc4-9de7-c3a2efde29a8';
