-- 0008_pickup_code_on_insert_and_drive_cleanup.sql
-- 1. Ensure Drive cleanup & pickup code columns exist idempotently
-- 2. Generate unique, easy-to-read 6-character pickup_code on BEFORE INSERT
-- 3. Keep pickup_code private (excluded from booking_queue_public)
-- 4. Update complete_booking_with_code() to verify 6-character codes (plus legacy V3D-XXXX)

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS drive_file_id TEXT,
  ADD COLUMN IF NOT EXISTS slicer_drive_file_id TEXT,
  ADD COLUMN IF NOT EXISTS files_deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pickup_code TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_pickup_code_unique
  ON public.bookings (pickup_code)
  WHERE pickup_code IS NOT NULL;

CREATE OR REPLACE FUNCTION public.generate_pickup_code()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  alphabet CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  alphabet_len CONSTANT INTEGER := length(alphabet);
  candidate TEXT;
  idx INTEGER;
  attempt INTEGER := 0;
BEGIN
  LOOP
    attempt := attempt + 1;
    candidate := '';
    FOR idx IN 1..6 LOOP
      candidate := candidate || substr(alphabet, floor(random() * alphabet_len)::int + 1, 1);
    END LOOP;

    IF NOT EXISTS (
      SELECT 1 FROM public.bookings WHERE pickup_code = candidate
    ) THEN
      RETURN candidate;
    END IF;

    IF attempt > 50 THEN
      RAISE EXCEPTION 'ไม่สามารถสร้างรหัสรับชิ้นงานที่ไม่ซ้ำได้';
    END IF;
  END LOOP;
END;
$$;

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

  IF NEW.start_time IS NOT NULL
     AND EXTRACT(ISODOW FROM NEW.start_time AT TIME ZONE 'Asia/Bangkok') IN (6, 7) THEN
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

  NEW.student_email := lower(coalesce(auth.jwt()->>'email', NEW.student_email));
  NEW.status := 'pending';
  NEW.pickup_code := coalesce(nullif(trim(NEW.pickup_code), ''), public.generate_pickup_code());
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_booking_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_email TEXT;
  buf_mins INTEGER;
  overlap_exists BOOLEAN;
BEGIN
  admin_email := lower(coalesce(auth.jwt()->>'email', NEW.approved_by, ''));

  IF NEW.requested_date IS NOT NULL
     AND EXTRACT(ISODOW FROM NEW.requested_date) IN (6, 7) THEN
    RAISE EXCEPTION 'ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้';
  END IF;

  IF NEW.start_time IS NOT NULL
     AND EXTRACT(ISODOW FROM NEW.start_time AT TIME ZONE 'Asia/Bangkok') IN (6, 7) THEN
    RAISE EXCEPTION 'ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้';
  END IF;

  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
    IF NEW.printer_id IS NULL OR NEW.start_time IS NULL OR NEW.estimated_minutes IS NULL OR NEW.estimated_minutes <= 0 THEN
      RAISE EXCEPTION 'การอนุมัติต้องระบุเครื่องพิมพ์ เวลาเริ่ม และเวลาพิมพ์';
    END IF;

    buf_mins := coalesce(NEW.buffer_minutes, 15);
    IF buf_mins < 15 OR buf_mins > 30 THEN
      RAISE EXCEPTION 'เวลาเผื่อพักเครื่องต้องอยู่ระหว่าง 15 ถึง 30 นาที';
    END IF;

    NEW.buffer_minutes := buf_mins;
    NEW.end_time := NEW.start_time + make_interval(mins => NEW.estimated_minutes + buf_mins);
    NEW.approved_by := admin_email;
    NEW.pickup_code := coalesce(
      nullif(trim(OLD.pickup_code), ''),
      nullif(trim(NEW.pickup_code), ''),
      public.generate_pickup_code()
    );

    SELECT EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id <> NEW.id
        AND b.printer_id = NEW.printer_id
        AND b.status = 'approved'
        AND b.start_time < NEW.end_time
        AND b.end_time > NEW.start_time
    ) INTO overlap_exists;

    IF overlap_exists THEN
      RAISE EXCEPTION 'ช่วงเวลาที่เลือกซ้อนทับกับคิวอื่นบนเครื่องพิมพ์นี้';
    END IF;
  ELSIF NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN
    IF coalesce(trim(NEW.reject_reason), '') = '' THEN
      RAISE EXCEPTION 'กรุณาระบุเหตุผลการปฏิเสธ';
    END IF;
    NEW.approved_by := admin_email;
  ELSIF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    NEW.completed_at := coalesce(NEW.completed_at, now());
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_booking_with_code(
  target_booking_id UUID,
  input_code TEXT,
  force_override BOOLEAN DEFAULT false
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  expected_norm TEXT;
  input_norm TEXT;
  is_legacy_v3d BOOLEAN;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'อนุญาตเฉพาะผู้ดูแลระบบเท่านั้น';
  END IF;

  SELECT id, status, pickup_code
    INTO rec
    FROM public.bookings
    WHERE id = target_booking_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ไม่พบรายการจองนี้';
  END IF;

  IF rec.status <> 'approved' THEN
    RAISE EXCEPTION 'สามารถปิดงานได้เฉพาะคิวที่อนุมัติแล้วเท่านั้น';
  END IF;

  IF NOT force_override AND coalesce(trim(rec.pickup_code), '') <> '' THEN
    expected_norm := upper(regexp_replace(rec.pickup_code, '[^A-Za-z0-9]', '', 'g'));
    input_norm := upper(regexp_replace(coalesce(input_code, ''), '[^A-Za-z0-9]', '', 'g'));
    is_legacy_v3d := expected_norm LIKE 'V3D%' AND length(expected_norm) = 7;

    IF input_norm = '' OR (
      input_norm <> expected_norm
      AND NOT (is_legacy_v3d AND input_norm = right(expected_norm, 4))
    ) THEN
      RAISE EXCEPTION 'รหัสยืนยันรับชิ้นงานไม่ถูกต้อง';
    END IF;
  END IF;

  UPDATE public.bookings
     SET status = 'completed',
         completed_at = now()
   WHERE id = target_booking_id;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_booking_with_code(UUID, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_booking_with_code(UUID, TEXT, BOOLEAN) TO authenticated;

-- Backfill any existing pending/approved bookings that don't yet have a pickup_code
UPDATE public.bookings
   SET pickup_code = public.generate_pickup_code()
 WHERE pickup_code IS NULL
   AND status IN ('pending', 'approved');
