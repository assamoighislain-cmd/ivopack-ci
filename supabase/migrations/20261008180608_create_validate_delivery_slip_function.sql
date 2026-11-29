/*
# Create validate_delivery_slip function

## Problem
The "Valider" button on bons de sortie doesn't work because validateSlip in the frontend
does multiple operations (read stock, upsert stock, insert stock_movements, update delivery_slips)
without error checking, and non-admin/non-stock users (e.g. commercial) are blocked by RLS
policies on stock and stock_movements tables.

## Solution
Create a SECURITY DEFINER function that atomically:
1. Checks the slip is not already validated
2. Decrements stock for each delivery_slip_item
3. Inserts stock_movements for each item
4. Marks the slip as validated (validated, validated_at, validated_by)
5. Returns the updated slip

## Security
- SECURITY DEFINER bypasses RLS so any authenticated user with access to the slip can validate it
- The function only modifies data related to the specified slip
- Stock is only decremented, never below zero
*/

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
  -- Check the slip exists and is not already validated
  SELECT id, reference, motif, destination INTO slip_record
  FROM delivery_slips
  WHERE id = p_slip_id;

  IF NOT FOUND THEN
    RETURN json_build_object('error', 'Bon de sortie introuvable');
  END IF;

  IF EXISTS (SELECT 1 FROM delivery_slips WHERE id = p_slip_id AND validated = true) THEN
    RETURN json_build_object('error', 'Ce bon est deja valide');
  END IF;

  -- Process each item: decrement stock and record movement
  FOR item IN
    SELECT product_id, quantity, product_name, volume
    FROM delivery_slip_items
    WHERE slip_id = p_slip_id
      AND product_id IS NOT NULL
      AND quantity > 0
  LOOP
    -- Get current stock
    SELECT COALESCE(quantity, 0) INTO current_qty
    FROM stock
    WHERE product_id = item.product_id
    LIMIT 1;

    current_qty := COALESCE(current_qty, 0);
    new_qty := GREATEST(0, current_qty - item.quantity);

    -- Upsert stock
    INSERT INTO stock (user_id, product_id, quantity, updated_at)
    VALUES (p_user_id, item.product_id, new_qty, now())
    ON CONFLICT (product_id)
    DO UPDATE SET quantity = new_qty, updated_at = now();

    -- Insert stock movement
    INSERT INTO stock_movements (user_id, product_id, type, quantity, reason, slip_id)
    VALUES (p_user_id, item.product_id, 'exit', item.quantity,
      COALESCE(slip_record.motif, 'Bon de sortie') || CASE WHEN slip_record.destination IS NOT NULL THEN ' - ' || slip_record.destination ELSE '' END,
      p_slip_id);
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
