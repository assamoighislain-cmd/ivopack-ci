/*
# Fix handle_new_user trigger

## Problem
The trigger function `handle_new_user` fails when called via the Supabase Admin API
(auth.admin.createUser) because:
1. No explicit search_path — the `user_profiles` table may not be found
2. Any exception in the trigger propagates as "Database error creating a New user"
   and blocks the entire user creation

## Changes
- Replace `handle_new_user` with a safer version that:
  - Sets `search_path = public` explicitly
  - Uses fully-qualified table name `public.user_profiles`
  - Catches all exceptions and returns NEW anyway (profile creation failure
    must NEVER block auth user creation — the edge function handles the profile update)
*/

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, email, role)
  VALUES (NEW.id, COALESCE(NEW.email, ''), 'commercial')
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never block user creation if profile insert fails
  RETURN NEW;
END;
$$;
