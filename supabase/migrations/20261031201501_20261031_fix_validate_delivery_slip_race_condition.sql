/*
# Fix: validate_delivery_slip race condition causing inconsistent stock debits

## Problem
26 validated delivery slips have duplicate stock_movements (same slip_id + product_id +
type='exit'). The function's "already validated" check is a TOCTOU race: two concurrent
validations both pass before either marks the slip, causing duplicate movements and
inconsistent stock debits.

## Solution
1. Remove duplicate stock_movements (keep the oldest one per slip+product+type).
2. Add a partial UNIQUE index on stock_movements (slip_id, product_id, type) to enforce
   idempotency at the database level.
3. Recreate validate_delivery_slip with SELECT ... FOR UPDATE row locking on the slip
   (concurrent calls block until the first finishes) and idempotent movement inserts
   (ON CONFLICT DO NOTHING).
*/

-- 1. Remove duplicate movements: keep the one with the smallest id per (slip_id, product_id, type)
DELETE FROM stock_movements
WHERE id IN (
  SELECT id FROM (
    SELECT id,
      ROW_NUMBER() OVER (
        PARTITION BY slip_id, product_id, type
        ORDER BY created_at ASC, id ASC
      ) AS rn
    FROM stock_movements
    WHERE slip_id IS NOT NULL
  ) t
  WHERE rn > 1
);

-- 2. Add partial unique index to prevent future duplicates
CREATE UNIQUE INDEX IF NOT EXISTS stock_movements_slip_product_type_uniq
  ON stock_movements (slip_id, product_id, type)
  WHERE slip_id IS NOT NULL;

-- 3. Recreate validate_delivery_slip with row locking + idempotent inserts
CREATE OR REPLACE FUNCTION public.validate_delivery_slip(p_slip_id uuid, p_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  slip_record RECORD;
  item RECORD;
  current_qty integer;
  new_qty integer;
BEGIN
  -- Lock the slip row so concurrent validations block until the first finishes
  SELECT id, reference, motif, destination INTO slip_record
  FROM delivery_slips
  WHERE id = p_slip_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'Bon de sortie introuvable');
  END IF;

  -- Re-check after lock: if already validated, another call already processed it
  IF EXISTS (SELECT 1 FROM delivery_slips WHERE id = p_slip_id AND validated = true) THEN
    RETURN json_build_object('error', 'Ce bon est deja valide');
  END IF;

  -- Process each item: decrement stock and record movement (idempotent)
  FOR item IN
    SELECT product_id, quantity, product_name, volume
    FROM delivery_slip_items
    WHERE slip_id = p_slip_id
      AND product_id IS NOT NULL
      AND quantity > 0
  LOOP
    -- Get current stock (locked to avoid concurrent overwrite)
    SELECT COALESCE(quantity, 0) INTO current_qty
    FROM stock
    WHERE product_id = item.product_id
    FOR UPDATE;

    current_qty := COALESCE(current_qty, 0);
    new_qty := GREATEST(0, current_qty - item.quantity);

    -- Upsert stock
    INSERT INTO stock (user_id, product_id, quantity, updated_at)
    VALUES (p_user_id, item.product_id, new_qty, now())
    ON CONFLICT (product_id)
    DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = now();

    -- Insert stock movement only if not already recorded (idempotent)
    INSERT INTO stock_movements (user_id, product_id, type, quantity, reason, slip_id)
    VALUES (p_user_id, item.product_id, 'exit', item.quantity,
      COALESCE(slip_record.motif, 'Bon de sortie') || CASE WHEN slip_record.destination IS NOT NULL THEN ' - ' || slip_record.destination ELSE '' END,
      p_slip_id)
    ON CONFLICT (slip_id, product_id, type) WHERE slip_id IS NOT NULL
    DO NOTHING;
  END LOOP;

  -- Mark the slip as validated
  UPDATE delivery_slips
  SET validated = true,
      validated_at = now(),
      validated_by = p_user_id
  WHERE id = p_slip_id;

  RETURN json_build_object('success', true);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.validate_delivery_slip(uuid, uuid) TO authenticated;
