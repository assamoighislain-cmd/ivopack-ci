/*
# Fix: Delivery slip items from orders stored pack quantity instead of unit quantity

## Problem
When a delivery slip is generated from an order, the order_items.quantity (which is in
packs) was copied directly to delivery_slip_items.quantity. But stock is managed in units
(bottles). So a 5-pack order was debiting 5 bottles instead of 5 × 80 = 400 bottles.

644 slip items across 529 validated delivery slips and 14 products are affected.

## Solution
For each affected delivery_slip_item where:
- The slip was generated from an order (order_id IS NOT NULL)
- The slip is validated
- The slip_item.quantity equals the order_item.quantity (proving it wasn't converted)
- The product has bottles_per_pack > 1 or units_per_packaging > 1

1. Calculate the correct unit quantity = order_pack_qty × pack_size
2. Update delivery_slip_items.quantity to the correct unit quantity
3. Update the corresponding stock_movements.quantity
4. Recalculate stock.quantity for each affected product by recomputing from all movements

## Important
- Stock is recalculated per affected product: current_stock + (sum of corrected movements - sum of old movements)
- The two already-fixed items for BS-0642 (ORA 500ML and BABI 250ML) are excluded because
  their slip_item.quantity no longer equals order_item.quantity
*/

-- Step 1: Create a temp table of affected items with their correct quantities
CREATE TEMP TABLE _fix_slip_items AS
SELECT
  dsi.id as item_id,
  dsi.slip_id,
  dsi.product_id,
  dsi.quantity as old_qty,
  oi.quantity as pack_qty,
  COALESCE(p.bottles_per_pack, p.units_per_packaging) as pack_size,
  (oi.quantity * COALESCE(p.bottles_per_pack, p.units_per_packaging)) as new_qty
FROM delivery_slip_items dsi
JOIN delivery_slips ds ON ds.id = dsi.slip_id
JOIN products p ON p.id = dsi.product_id
JOIN order_items oi ON oi.order_id = ds.order_id AND oi.product_id = dsi.product_id
WHERE ds.order_id IS NOT NULL
  AND ds.validated = true
  AND oi.quantity = dsi.quantity
  AND COALESCE(p.bottles_per_pack, p.units_per_packaging) > 1;

-- Step 2: Update delivery_slip_items to correct unit quantities
UPDATE delivery_slip_items dsi
SET quantity = f.new_qty
FROM _fix_slip_items f
WHERE dsi.id = f.item_id;

-- Step 3: Update stock_movements to correct unit quantities
UPDATE stock_movements sm
SET quantity = f.new_qty
FROM _fix_slip_items f
WHERE sm.slip_id = f.slip_id
  AND sm.product_id = f.product_id
  AND sm.type = 'exit'
  AND sm.quantity = f.old_qty;

-- Step 4: Recalculate stock for each affected product
-- For each affected product: new_stock = current_stock - sum(old_qty) + sum(new_qty)
UPDATE stock s
SET quantity = s.quantity - diff.qty_delta, updated_at = now()
FROM (
  SELECT product_id, SUM(new_qty - old_qty) as qty_delta
  FROM _fix_slip_items
  GROUP BY product_id
) diff
WHERE s.product_id = diff.product_id;

-- Step 5: Also fix products that may not have a stock row yet but should
INSERT INTO stock (user_id, product_id, quantity, updated_at)
SELECT
  '00000000-0000-0000-0000-000000000000'::uuid as user_id,
  product_id,
  SUM(qty_delta) as quantity,
  now()
FROM (
  SELECT product_id, SUM(new_qty - old_qty) as qty_delta
  FROM _fix_slip_items
  GROUP BY product_id
) t
WHERE NOT EXISTS (SELECT 1 FROM stock s WHERE s.product_id = t.product_id)
GROUP BY product_id
ON CONFLICT (product_id) DO UPDATE SET quantity = stock.quantity, updated_at = now();
