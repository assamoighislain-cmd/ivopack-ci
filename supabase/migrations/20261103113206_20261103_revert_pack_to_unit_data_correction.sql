/*
# Revert: undo the pack-to-unit data correction — user will fix via inventory

## Context
The previous migration converted delivery_slip_items and stock_movements from pack
quantities to unit quantities for order-generated validated slips. The user prefers to
keep existing data as-is and will correct stock themselves through an inventory.
Only the code fix (deliverySlip.ts) should remain for future delivery slips.

## What this does
1. Add back the stock delta that was subtracted (restoring stock to pre-correction values).
2. Revert delivery_slip_items.quantity back to order_items.quantity (packs).
3. Revert stock_movements.quantity back to order_items.quantity (packs).
*/

-- Step 1: Compute the delta to add back to stock
CREATE TEMP TABLE _revert_delta AS
SELECT
  dsi.product_id,
  SUM(dsi.quantity - oi.quantity) as qty_to_add_back
FROM delivery_slip_items dsi
JOIN delivery_slips ds ON ds.id = dsi.slip_id
JOIN products p ON p.id = dsi.product_id
JOIN order_items oi ON oi.order_id = ds.order_id AND oi.product_id = dsi.product_id
WHERE ds.order_id IS NOT NULL
  AND ds.validated = true
  AND COALESCE(p.bottles_per_pack, p.units_per_packaging) > 1
  AND dsi.quantity != oi.quantity
GROUP BY dsi.product_id;

-- Step 2: Add back the stock delta first (while slip items still have unit quantities)
UPDATE stock s
SET quantity = s.quantity + r.qty_to_add_back, updated_at = now()
FROM _revert_delta r
WHERE s.product_id = r.product_id;

-- Step 3: Revert delivery_slip_items back to original pack quantities
UPDATE delivery_slip_items
SET quantity = oi.quantity
FROM delivery_slips ds, order_items oi, products p
WHERE delivery_slip_items.slip_id = ds.id
  AND oi.order_id = ds.order_id
  AND oi.product_id = delivery_slip_items.product_id
  AND p.id = delivery_slip_items.product_id
  AND ds.order_id IS NOT NULL
  AND ds.validated = true
  AND COALESCE(p.bottles_per_pack, p.units_per_packaging) > 1
  AND delivery_slip_items.quantity != oi.quantity;

-- Step 4: Revert stock_movements back to original pack quantities
UPDATE stock_movements
SET quantity = oi.quantity
FROM delivery_slips ds, order_items oi, products p
WHERE stock_movements.slip_id = ds.id
  AND oi.order_id = ds.order_id
  AND oi.product_id = stock_movements.product_id
  AND p.id = stock_movements.product_id
  AND ds.order_id IS NOT NULL
  AND ds.validated = true
  AND stock_movements.type = 'exit'
  AND stock_movements.slip_id IS NOT NULL
  AND COALESCE(p.bottles_per_pack, p.units_per_packaging) > 1
  AND stock_movements.quantity != oi.quantity;
