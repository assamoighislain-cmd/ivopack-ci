/*
# Fix: Convert pack quantities to bottle units in old delivery slip items

## Problem
697 delivery_slip_items generated from orders have pack quantities (e.g. 5) instead of
bottle quantities (e.g. 400). The pack-to-unit conversion was missing in the code that
created delivery slips from orders. This affected 647 validated + 5 non-validated items.

## Solution
1. Update delivery_slip_items.quantity = order_items.quantity × pack_size for all
   affected items (where slip quantity = order quantity and product has pack info).
2. Update stock_movements.quantity to match the corrected slip_items quantity for
   validated slips (so the movement journal shows the correct bottle count).
3. Do NOT update the stock table — the user will adjust stock via inventory as agreed.

## Important notes
- Only items where slip quantity equals order quantity (unconverted) are touched.
- Products without pack info (bottles_per_pack / units_per_packaging) are skipped.
- Stock table is intentionally NOT modified; user corrects it via inventory.
*/

-- 1. Fix delivery_slip_items quantities
UPDATE delivery_slip_items dsi
SET quantity = new_qty.new_quantity
FROM (
  SELECT
    dsi_inner.id AS slip_item_id,
    oi.quantity * COALESCE(
      p.bottles_per_pack,
      p.units_per_packaging,
      1
    ) AS new_quantity
  FROM delivery_slip_items dsi_inner
  JOIN delivery_slips ds ON dsi_inner.slip_id = ds.id
  JOIN order_items oi ON oi.order_id = ds.order_id AND oi.product_id = dsi_inner.product_id
  JOIN products p ON dsi_inner.product_id = p.id
  WHERE ds.order_id IS NOT NULL
    AND dsi_inner.quantity = oi.quantity
    AND COALESCE(p.bottles_per_pack, p.units_per_packaging) IS NOT NULL
    AND COALESCE(p.bottles_per_pack, p.units_per_packaging) > 1
) new_qty
WHERE dsi.id = new_qty.slip_item_id;

-- 2. Fix stock_movements for validated slips (so journal shows correct bottle count)
UPDATE stock_movements sm
SET quantity = corrected.corrected_quantity
FROM (
  SELECT
    sm_inner.id AS movement_id,
    dsi.quantity AS corrected_quantity
  FROM stock_movements sm_inner
  JOIN delivery_slip_items dsi ON dsi.slip_id = sm_inner.slip_id
    AND dsi.product_id = sm_inner.product_id
  JOIN delivery_slips ds ON dsi.slip_id = ds.id
  WHERE sm_inner.type = 'exit'
    AND sm_inner.slip_id IS NOT NULL
    AND ds.order_id IS NOT NULL
    AND ds.validated = true
) corrected
WHERE sm.id = corrected.movement_id;
