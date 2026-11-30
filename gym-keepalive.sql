-- Run only on the FITNESS GYM Supabase project.
CREATE OR REPLACE FUNCTION public.gym_keep_alive()
RETURNS timestamptz LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$ SELECT now(); $$;
REVOKE ALL ON FUNCTION public.gym_keep_alive() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gym_keep_alive() TO anon, authenticated;
