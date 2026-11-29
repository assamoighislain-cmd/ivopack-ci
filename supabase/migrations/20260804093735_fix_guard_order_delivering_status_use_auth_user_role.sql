/*
# Fix: guard_order_delivering_status had the same unreliable role lookup pattern

Replace the direct `SELECT role FROM user_profiles WHERE id = auth.uid()`
with `auth_user_role()` for consistency and reliability.
*/

CREATE OR REPLACE FUNCTION public.guard_order_delivering_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller_role text;
BEGIN
  IF NEW.status = 'delivering' AND (OLD.status IS NULL OR OLD.status <> 'delivering') THEN
    caller_role := auth_user_role();
    IF caller_role IS DISTINCT FROM 'admin' AND caller_role IS DISTINCT FROM 'assistante_direction' THEN
      RAISE EXCEPTION 'Seul un administrateur peut mettre une commande en livraison.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
