-- 0010_audit_security_and_consistency.sql
-- 1. Enforce is_admin() and restrict EXECUTE on public.set_active_term()
-- 2. Preserve existing public.users_role.role on re-login (respect manual admin overrides)
-- 3. Unconditionally generate pickup_code and reset admin-only fields on bookings INSERT

-- 1. Lock down set_active_term() strictly to admins
CREATE OR REPLACE FUNCTION public.set_active_term(target_term_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'อนุญาตเฉพาะผู้ดูแลระบบเท่านั้น';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.academic_terms WHERE id = target_term_id) THEN
    RAISE EXCEPTION 'ไม่พบภาคเรียนที่ระบุ';
  END IF;

  UPDATE public.academic_terms SET is_active = false WHERE is_active = true;
  UPDATE public.academic_terms SET is_active = true WHERE id = target_term_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_active_term(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_active_term(UUID) TO authenticated;

-- 2. Preserve existing role in users_role on auth.users UPDATE (only infer role on initial INSERT)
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
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.users_role.avatar_url);

  RETURN NEW;
END;
$$;

-- 3. Unconditionally generate pickup_code and clear admin-managed fields on INSERT
CREATE OR REPLACE FUNCTION public.validate_booking_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_term_id UUID;
  has_model_file BOOLEAN;
  has_slicer_file BOOLEAN;
BEGIN
  -- Auto-attach active academic term when available (remains NULL if no active term exists)
  IF NEW.term_id IS NULL THEN
    SELECT id
      INTO active_term_id
      FROM public.academic_terms
      WHERE is_active = true
      LIMIT 1;
    NEW.term_id := active_term_id;
  END IF;

  -- Strictly block Saturday (6) and Sunday (7) in Asia/Bangkok
  IF NEW.requested_date IS NOT NULL
     AND EXTRACT(ISODOW FROM NEW.requested_date) IN (6, 7) THEN
    RAISE EXCEPTION 'ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้';
  END IF;

  has_model_file := coalesce(trim(NEW.drive_file_url), '') <> '' OR coalesce(trim(NEW.file_path), '') <> '';
  has_slicer_file := coalesce(trim(NEW.slicer_drive_url), '') <> '' OR coalesce(trim(NEW.slicer_image_path), '') <> '';

  IF NEW.option = 'A' THEN
    IF NEW.estimated_minutes IS NULL OR NEW.estimated_minutes <= 0 THEN
      RAISE EXCEPTION 'แบบ A ต้องระบุเวลาพิมพ์เป็นนาที';
    END IF;
    IF NOT has_model_file OR NOT has_slicer_file THEN
      RAISE EXCEPTION 'แบบ A ต้องอัปโหลดทั้งไฟล์โมเดลและภาพ Slicer';
    END IF;
  ELSIF NEW.option = 'B' THEN
    IF NOT has_model_file THEN
      RAISE EXCEPTION 'แบบ B ต้องอัปโหลดไฟล์ .stl';
    END IF;
    -- notes is optional for Option B
  END IF;

  -- Force server-controlled fields so students cannot spoof pickup_code or admin scheduling columns
  NEW.student_email := lower(coalesce(auth.jwt()->>'email', NEW.student_email));
  NEW.status := 'pending';
  NEW.pickup_code := public.generate_pickup_code();
  NEW.printer_id := NULL;
  NEW.start_time := NULL;
  NEW.end_time := NULL;
  NEW.buffer_minutes := NULL;
  NEW.approved_by := NULL;
  NEW.reject_reason := NULL;
  NEW.rejected_at := NULL;
  NEW.completed_at := NULL;
  NEW.files_deleted_at := NULL;
  RETURN NEW;
END;
$$;
