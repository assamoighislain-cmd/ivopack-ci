-- Revert: only admin and assistante_direction can assign orders to livreurs (commercial removed)
CREATE OR REPLACE FUNCTION guard_order_livreur_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_role text;
BEGIN
  SELECT role INTO current_role FROM user_profiles WHERE id = auth.uid();

  IF TG_OP = 'UPDATE' THEN
    IF NEW.livreur_id IS DISTINCT FROM OLD.livreur_id THEN
      IF current_role NOT IN ('admin', 'assistante_direction') THEN
        RAISE EXCEPTION 'Seul un administrateur ou l''assistante de direction peut assigner une commande à un livreur.'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.livreur_id IS NOT NULL AND current_role NOT IN ('admin', 'assistante_direction') THEN
      RAISE EXCEPTION 'Seul un administrateur ou l''assistante de direction peut assigner une commande à un livreur.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
