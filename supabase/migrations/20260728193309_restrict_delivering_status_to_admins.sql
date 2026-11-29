-- Empêcher tout utilisateur non-admin de passer une commande en 'delivering'
-- Seul un administrateur peut mettre une commande en livraison.

CREATE OR REPLACE FUNCTION guard_order_delivering_status()
RETURNS TRIGGER AS $$
DECLARE
  caller_role TEXT;
BEGIN
  IF NEW.status = 'delivering' AND (OLD.status IS NULL OR OLD.status <> 'delivering') THEN
    SELECT role INTO caller_role FROM user_profiles WHERE id = auth.uid();
    IF caller_role IS DISTINCT FROM 'admin' THEN
      RAISE EXCEPTION 'Seul un administrateur peut mettre une commande en livraison.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_guard_order_delivering ON orders;
CREATE TRIGGER trg_guard_order_delivering
  BEFORE UPDATE ON orders
  FOR EACH ROW
  EXECUTE FUNCTION guard_order_delivering_status();
