/*
The migration 20260804093721 was marked applied but the function body
in the database still uses the old `SELECT role FROM user_profiles WHERE id = auth.uid()`
pattern, which fails inside a SECURITY DEFINER function because auth.uid()
can resolve incorrectly. Re-apply the fix using auth_user_role().
*/

CREATE OR REPLACE FUNCTION public.guard_order_livreur_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  caller_role text;
BEGIN
  caller_role := auth_user_role();

  IF TG_OP = 'UPDATE' THEN
    IF NEW.livreur_id IS DISTINCT FROM OLD.livreur_id THEN
      IF caller_role NOT IN ('admin', 'assistante_direction') THEN
        RAISE EXCEPTION 'Seul un administrateur ou l''assistante de direction peut assigner une commande à un livreur.'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.livreur_id IS NOT NULL AND caller_role NOT IN ('admin', 'assistante_direction') THEN
      RAISE EXCEPTION 'Seul un administrateur ou l''assistante de direction peut assigner une commande à un livreur.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_livreur ON orders;
CREATE TRIGGER trg_guard_order_livreur
  BEFORE INSERT OR UPDATE OF livreur_id ON orders
  FOR EACH ROW
  EXECUTE FUNCTION guard_order_livreur_assignment();
