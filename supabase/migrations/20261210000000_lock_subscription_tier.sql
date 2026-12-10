-- Lock profiles.subscription_tier so users cannot change their own plan.
--
-- Problem: the "own_profiles" RLS policy lets a signed-in user UPDATE/INSERT
-- their whole profile row, including subscription_tier. Anyone could run
--   supabase.from('profiles').update({ subscription_tier: 'elite' })
-- from the browser console and get premium limits for free.
--
-- Fix: a trigger that only lets trusted roles (service_role, e.g. a payment
-- webhook, or postgres in the SQL editor) set the tier. Requests made with the
-- anon or authenticated role (the browser) cannot change it:
--   * INSERT: tier is forced to 'free'
--   * UPDATE: changing the tier raises an error; other columns still update.
-- Safe to run more than once.

CREATE OR REPLACE FUNCTION public.protect_subscription_tier()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- current_user is 'anon' or 'authenticated' for requests from the app.
  -- service_role and postgres (and SECURITY DEFINER functions they own) pass.
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.subscription_tier := 'free';
    ELSIF NEW.subscription_tier IS DISTINCT FROM OLD.subscription_tier THEN
      RAISE EXCEPTION 'subscription_tier can only be changed by the server'
        USING ERRCODE = '42501'; -- insufficient_privilege
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_subscription_tier ON public.profiles;
CREATE TRIGGER protect_subscription_tier
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_subscription_tier();
