/*
# Create validate_entry_slip function

## Problem
Same issue as delivery_slips: the validateSlip function in BonsEntreeTab does multiple
operations (read stock, upsert stock, insert stock_movements, update entry_slips) without
error checking, and non-admin/non-stock users are blocked by RLS policies.

## Solution
Create a SECURITY DEFINER function that atomically:
1. Checks the slip is not already validated
2. Increments stock for each entry_slip_item
3. Inserts stock_movements for each item
4. Marks the slip as validated

## Security
- SECURITY DEFINER bypasses RLS so any authenticated user can validate
- Stock is only incremented
*/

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
  SELECT id, reference, motif, source INTO slip_record
  FROM entry_slips
  WHERE id = p_slip_id;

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
    SELECT COALESCE(quantity, 0) INTO current_qty
    FROM stock
    WHERE product_id = item.product_id
    LIMIT 1;

    current_qty := COALESCE(current_qty, 0);
    new_qty := current_qty + item.quantity;

    INSERT INTO stock (user_id, product_id, quantity, updated_at)
    VALUES (p_user_id, item.product_id, new_qty, now())
    ON CONFLICT (product_id)
    DO UPDATE SET quantity = new_qty, updated_at = now();

    INSERT INTO stock_movements (user_id, product_id, type, quantity, reason, entry_slip_id)
    VALUES (p_user_id, item.product_id, 'entry', item.quantity,
      COALESCE(slip_record.motif, 'Bon d''entree') || CASE WHEN slip_record.source IS NOT NULL THEN ' - ' || slip_record.source ELSE '' END,
      p_slip_id);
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
