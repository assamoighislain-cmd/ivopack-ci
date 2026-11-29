-- Allow the assigned livreur to set status to 'delivering'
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
    IF caller_role IS DISTINCT FROM 'admin'
       AND caller_role IS DISTINCT FROM 'assistante_direction'
       AND caller_role IS DISTINCT FROM 'livreur' THEN
      RAISE EXCEPTION 'Seul un administrateur ou le livreur assigne peut mettre une commande en livraison.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;