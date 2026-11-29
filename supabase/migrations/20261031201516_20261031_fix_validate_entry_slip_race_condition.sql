/*
# Fix: validate_entry_slip race condition (same as delivery_slip fix)

## Problem
11 validated entry slips have duplicate stock_movements due to the same TOCTOU race.

## Solution
1. Remove duplicate movements for entry slips (keep oldest per entry_slip_id + product_id + type).
2. Add partial UNIQUE index on stock_movements (entry_slip_id, product_id, type).
3. Recreate validate_entry_slip with FOR UPDATE locking + idempotent inserts.
*/

-- 1. Remove duplicate movements for entry slips
DELETE FROM stock_movements
WHERE id IN (
  SELECT id FROM (
    SELECT id,
      ROW_NUMBER() OVER (
        PARTITION BY entry_slip_id, product_id, type
        ORDER BY created_at ASC, id ASC
      ) AS rn
    FROM stock_movements
    WHERE entry_slip_id IS NOT NULL
  ) t
  WHERE rn > 1
);

-- 2. Add partial unique index for entry slip movements
CREATE UNIQUE INDEX IF NOT EXISTS stock_movements_entry_slip_product_type_uniq
  ON stock_movements (entry_slip_id, product_id, type)
  WHERE entry_slip_id IS NOT NULL;

-- 3. Recreate validate_entry_slip with row locking + idempotent inserts
CREATE OR REPLACE FUNCTION public.validate_entry_slip(p_slip_id uuid, p_user_id uuid)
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
  -- Lock the slip row so concurrent validations block
  SELECT id, reference, motif, source INTO slip_record
  FROM entry_slips
  WHERE id = p_slip_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'Bon d''entree introuvable');
  END IF;

  IF EXISTS (SELECT 1 FROM entry_slips WHERE id = p_slip_id AND validated = true) THEN
    RETURN json_build_object('error', 'Ce bon est deja valide');
  END IF;

  FOR item IN
    SELECT product_id, quantity, product_name, volume
    FROM entry_slip_items
    WHERE slip_id = p_slip_id
      AND product_id IS NOT NULL
      AND quantity > 0
  LOOP
    -- Lock stock row to avoid concurrent overwrite
    SELECT COALESCE(quantity, 0) INTO current_qty
    FROM stock
    WHERE product_id = item.product_id
    FOR UPDATE;

    current_qty := COALESCE(current_qty, 0);
    new_qty := current_qty + item.quantity;

    INSERT INTO stock (user_id, product_id, quantity, updated_at)
    VALUES (p_user_id, item.product_id, new_qty, now())
    ON CONFLICT (product_id)
    DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = now();

    -- Idempotent movement insert
    INSERT INTO stock_movements (user_id, product_id, type, quantity, reason, entry_slip_id)
    VALUES (p_user_id, item.product_id, 'entry', item.quantity,
      COALESCE(slip_record.motif, 'Bon d''entree') || CASE WHEN slip_record.source IS NOT NULL THEN ' - ' || slip_record.source ELSE '' END,
      p_slip_id)
    ON CONFLICT (entry_slip_id, product_id, type) WHERE entry_slip_id IS NOT NULL
    DO NOTHING;
  END LOOP;

  UPDATE entry_slips
  SET validated = true,
      validated_at = now(),
      validated_by = p_user_id
  WHERE id = p_slip_id;

  RETURN json_build_object('success', true);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.validate_entry_slip(uuid, uuid) TO authenticated;
