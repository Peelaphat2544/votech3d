-- 0006_profile_avatar_and_autorole.sql
-- 1. Add avatar_url to public.users_role for Google profile photo sync
-- 2. Auto-assign role by @psuwit.ac.th email pattern:
--    - Numeric local part (e.g. 65123@psuwit.ac.th) -> 'student'
--    - Non-numeric / alphabetic local part (e.g. name@psuwit.ac.th) -> 'admin'
-- 3. Sync full_name and avatar_url on both INSERT and UPDATE of auth.users

ALTER TABLE public.users_role
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

CREATE OR REPLACE FUNCTION public.infer_psuwit_role(email TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lower(trim(coalesce(email, ''))) ~ '^[0-9]+@psuwit\.ac\.th$' THEN 'student'
    WHEN lower(trim(coalesce(email, ''))) LIKE '%@psuwit.ac.th' THEN 'admin'
    ELSE 'student'
  END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_email TEXT;
  next_name TEXT;
  next_avatar TEXT;
  inferred_role TEXT;
BEGIN
  user_email := lower(trim(coalesce(NEW.email, '')));
  IF user_email NOT LIKE '%@psuwit.ac.th' THEN
    RAISE EXCEPTION 'อนุญาตเฉพาะบัญชี @psuwit.ac.th เท่านั้น';
  END IF;

  next_name := trim(coalesce(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    ''
  ));

  next_avatar := nullif(trim(coalesce(
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'picture',
    ''
  )), '');

  inferred_role := public.infer_psuwit_role(user_email);

  INSERT INTO public.users_role (email, user_id, full_name, avatar_url, role)
  VALUES (
    user_email,
    NEW.id,
    next_name,
    next_avatar,
    inferred_role
  )
  ON CONFLICT (email) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        full_name = CASE
          WHEN coalesce(EXCLUDED.full_name, '') <> '' THEN EXCLUDED.full_name
          ELSE public.users_role.full_name
        END,
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.users_role.avatar_url),
        role = CASE
          WHEN public.users_role.role = 'admin' OR EXCLUDED.role = 'admin' THEN 'admin'
          ELSE 'student'
        END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;
CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF email, raw_user_meta_data ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill existing users_role rows with Google profile avatar/name and inferred role
UPDATE public.users_role ur
SET
  full_name = CASE
    WHEN coalesce(trim(au.raw_user_meta_data->>'full_name'), trim(au.raw_user_meta_data->>'name'), '') <> ''
      THEN coalesce(nullif(trim(au.raw_user_meta_data->>'full_name'), ''), nullif(trim(au.raw_user_meta_data->>'name'), ''))
    ELSE ur.full_name
  END,
  avatar_url = COALESCE(
    nullif(trim(au.raw_user_meta_data->>'avatar_url'), ''),
    nullif(trim(au.raw_user_meta_data->>'picture'), ''),
    ur.avatar_url
  ),
  role = CASE
    WHEN ur.role = 'admin' OR public.infer_psuwit_role(ur.email) = 'admin' THEN 'admin'
    ELSE 'student'
  END
FROM auth.users au
WHERE au.id = ur.user_id OR lower(au.email) = lower(ur.email);
