/*
# Prevent admin self-role-change

## Problem
An admin can change their OWN role via the User Management dropdown.
If an admin switches their own role from "admin" to e.g. "commercial",
they immediately lose access to the admin menu (Utilisateurs, Commerciaux, etc.)
and cannot get it back — locking themselves out.

## Solution
1. Add a BEFORE UPDATE trigger on `user_profiles` that blocks any user
   from changing their own `role` column. Only admins can change OTHER
   users' roles. A user can still edit their own `full_name`.
2. Make the trigger idempotent (DROP IF EXISTS before CREATE).

## Security changes
- New trigger function `prevent_self_role_change()` — SECURITY DEFINER
  so it can read `user_profiles` without RLS recursion.
- New trigger `trg_prevent_self_role_change` on `user_profiles`.
*/

-- Function that raises an exception if a user is changing their own role
CREATE OR REPLACE FUNCTION prevent_self_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- If the user is updating their OWN row AND the role column changed
  IF auth.uid() = NEW.id
     AND OLD.role IS DISTINCT FROM NEW.role THEN
    RAISE EXCEPTION 'Vous ne pouvez pas modifier votre propre role';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_self_role_change ON user_profiles;
CREATE TRIGGER trg_prevent_self_role_change
  BEFORE UPDATE ON user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION prevent_self_role_change();
