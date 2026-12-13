-- 0011_owner_and_staff_admin_allowlist.sql
-- 1. Upgrade RBAC from ('admin', 'student') to ('owner', 'admin', 'student')
-- 2. Enforce strict staff-only Admin allowlist (no automatic Admin promotion on login)
-- 3. Support multiple Admins and atomic Ownership transfer via SECURITY DEFINER RPCs
-- 4. Lock down direct client writes on public.users_role so only Owner RPCs mutate roles

-- 1. Update role CHECK constraint on public.users_role
DO $$
DECLARE
  con_name TEXT;
BEGIN
  SELECT c.conname
    INTO con_name
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
   WHERE n.nspname = 'public'
     AND t.relname = 'users_role'
     AND c.contype = 'c'
     AND pg_get_constraintdef(c.oid) LIKE '%role%';

  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.users_role DROP CONSTRAINT %I', con_name);
  END IF;
END $$;

ALTER TABLE public.users_role
  ADD CONSTRAINT users_role_role_check
  CHECK (role IN ('owner', 'admin', 'student'));

-- 2. Bootstrap initial Owner (peelaphat@psuwit.ac.th) if no owner exists yet
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users_role WHERE role = 'owner') THEN
    INSERT INTO public.users_role (email, role)
    VALUES ('peelaphat@psuwit.ac.th', 'owner')
    ON CONFLICT (email) DO UPDATE
      SET role = 'owner';
  END IF;
END $$;

-- Guarantee strictly at most one Owner in the entire system
CREATE UNIQUE INDEX IF NOT EXISTS users_role_single_owner_idx
  ON public.users_role ((true))
  WHERE role = 'owner';

-- 3. Role & staff-email helper functions
CREATE OR REPLACE FUNCTION public.is_staff_psuwit_email(target_email TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    lower(trim(coalesce(target_email, ''))) ~ '^[a-z0-9._%+-]+@psuwit\.ac\.th$'
    AND NOT (lower(trim(coalesce(target_email, ''))) ~ '^[0-9]+@psuwit\.ac\.th$');
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_psuwit_user()
    AND EXISTS (
      SELECT 1 FROM public.users_role
      WHERE lower(email) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role = 'owner'
    );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_psuwit_user()
    AND EXISTS (
      SELECT 1 FROM public.users_role
      WHERE lower(email) = lower(coalesce(auth.jwt()->>'email', ''))
        AND role IN ('owner', 'admin')
    );
$$;

-- 4. Stop auto-promoting unlisted staff emails on login:
--    New unlisted accounts always default to 'student'; pre-whitelisted 'owner'/'admin'
--    accounts keep their assigned role on first sign-in while syncing user_id & profile.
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

  INSERT INTO public.users_role (email, user_id, full_name, avatar_url, role)
  VALUES (
    user_email,
    NEW.id,
    next_name,
    next_avatar,
    'student'
  )
  ON CONFLICT (email) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        full_name = CASE
          WHEN coalesce(EXCLUDED.full_name, '') <> '' THEN EXCLUDED.full_name
          ELSE public.users_role.full_name
        END,
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.users_role.avatar_url);

  RETURN NEW;
END;
$$;

-- 5. Lock down direct client mutations on public.users_role (SELECT remains allowed for own row & admins)
DROP POLICY IF EXISTS "users_role_admin_manage" ON public.users_role;

-- 6. Owner-only SECURITY DEFINER RPCs for Admin team management & Ownership transfer
CREATE OR REPLACE FUNCTION public.add_admin_member(
  target_email TEXT,
  target_name TEXT DEFAULT NULL
)
RETURNS public.users_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  norm_email TEXT;
  clean_name TEXT;
  existing_role TEXT;
  result_row public.users_role;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'อนุญาตเฉพาะเจ้าของระบบเท่านั้น';
  END IF;

  norm_email := lower(trim(coalesce(target_email, '')));
  clean_name := nullif(trim(coalesce(target_name, '')), '');

  IF NOT public.is_staff_psuwit_email(norm_email) THEN
    RAISE EXCEPTION 'กรุณาระบุอีเมลบุคลากร @psuwit.ac.th ที่ไม่ใช่รหัสนักเรียน';
  END IF;

  SELECT role
    INTO existing_role
    FROM public.users_role
   WHERE lower(email) = norm_email
   FOR UPDATE;

  IF existing_role = 'owner' THEN
    RAISE EXCEPTION 'อีเมลนี้เป็นเจ้าของระบบอยู่แล้ว';
  END IF;

  IF existing_role = 'admin' THEN
    RAISE EXCEPTION 'อีเมลนี้เป็นผู้ดูแลระบบอยู่แล้ว';
  END IF;

  INSERT INTO public.users_role (email, full_name, role)
  VALUES (norm_email, clean_name, 'admin')
  ON CONFLICT (email) DO UPDATE
    SET role = 'admin',
        full_name = CASE
          WHEN coalesce(public.users_role.full_name, '') = '' AND EXCLUDED.full_name IS NOT NULL
            THEN EXCLUDED.full_name
          ELSE public.users_role.full_name
        END
  RETURNING * INTO result_row;

  RETURN result_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_admin_member(target_email TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  norm_email TEXT;
  target_row public.users_role;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'อนุญาตเฉพาะเจ้าของระบบเท่านั้น';
  END IF;

  norm_email := lower(trim(coalesce(target_email, '')));

  SELECT *
    INTO target_row
    FROM public.users_role
   WHERE lower(email) = norm_email
   FOR UPDATE;

  IF NOT FOUND OR target_row.role = 'student' THEN
    RAISE EXCEPTION 'ไม่พบผู้ดูแลระบบที่ระบุ';
  END IF;

  IF target_row.role = 'owner' THEN
    RAISE EXCEPTION 'ไม่สามารถถอดสิทธิ์เจ้าของระบบได้ กรุณาโอนสิทธิ์เจ้าของก่อน';
  END IF;

  IF target_row.user_id IS NULL THEN
    DELETE FROM public.users_role WHERE lower(email) = norm_email;
  ELSE
    UPDATE public.users_role
       SET role = 'student'
     WHERE lower(email) = norm_email;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.transfer_ownership(target_email TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  norm_email TEXT;
  caller_email TEXT;
  target_row public.users_role;
BEGIN
  IF NOT public.is_owner() THEN
    RAISE EXCEPTION 'อนุญาตเฉพาะเจ้าของระบบเท่านั้น';
  END IF;

  norm_email := lower(trim(coalesce(target_email, '')));
  caller_email := lower(trim(coalesce(auth.jwt()->>'email', '')));

  IF norm_email = caller_email THEN
    RAISE EXCEPTION 'คุณเป็นเจ้าของระบบอยู่แล้ว';
  END IF;

  IF NOT public.is_staff_psuwit_email(norm_email) THEN
    RAISE EXCEPTION 'สามารถโอนสิทธิ์เจ้าของได้เฉพาะบุคลากร @psuwit.ac.th เท่านั้น';
  END IF;

  SELECT *
    INTO target_row
    FROM public.users_role
   WHERE lower(email) = norm_email
   FOR UPDATE;

  IF NOT FOUND OR target_row.role <> 'admin' THEN
    RAISE EXCEPTION 'กรุณาเพิ่มอีเมลนี้เป็นผู้ดูแลระบบก่อนโอนสิทธิ์เจ้าของ';
  END IF;

  -- Lock current owner row, demote to admin first so the single-owner unique index never conflicts
  PERFORM 1 FROM public.users_role WHERE role = 'owner' FOR UPDATE;

  UPDATE public.users_role
     SET role = 'admin'
   WHERE role = 'owner';

  UPDATE public.users_role
     SET role = 'owner'
   WHERE lower(email) = norm_email;
END;
$$;

REVOKE ALL ON FUNCTION public.add_admin_member(TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.remove_admin_member(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transfer_ownership(TEXT) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.add_admin_member(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_admin_member(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_ownership(TEXT) TO authenticated;
