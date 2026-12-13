-- 0013_print_mode_self_or_teacher.sql
-- 1. Add print_mode ('self' | 'teacher') to bookings & booking_queue_public
-- 2. Enforce Option A => 'self' (student operates printer at booked slot)
--    Option B => 'self' or 'teacher' (teacher-printed timing is not guaranteed)
-- 3. Mirror print_mode into booking_queue_public for calendar and queue views

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS print_mode TEXT NOT NULL DEFAULT 'self';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'bookings_print_mode_check'
      AND conrelid = 'public.bookings'::regclass
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_print_mode_check
      CHECK (print_mode IN ('self', 'teacher'));
  END IF;
END $$;

ALTER TABLE public.booking_queue_public
  ADD COLUMN IF NOT EXISTS print_mode TEXT NOT NULL DEFAULT 'self';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'booking_queue_public_print_mode_check'
      AND conrelid = 'public.booking_queue_public'::regclass
  ) THEN
    ALTER TABLE public.booking_queue_public
      ADD CONSTRAINT booking_queue_public_print_mode_check
      CHECK (print_mode IN ('self', 'teacher'));
  END IF;
END $$;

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

  -- Strictly block Saturday (6) and Sunday (7)
  IF NEW.requested_date IS NOT NULL
     AND EXTRACT(ISODOW FROM NEW.requested_date) IN (6, 7) THEN
    RAISE EXCEPTION 'ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้';
  END IF;

  -- Validate requested time range strictly within 09:00 - 18:00
  IF (NEW.requested_start_time IS NULL) <> (NEW.requested_end_time IS NULL) THEN
    RAISE EXCEPTION 'กรุณาระบุเวลาเริ่มต้นและเวลาสิ้นสุดให้ครบถ้วน';
  END IF;

  IF NEW.requested_start_time IS NOT NULL AND NEW.requested_end_time IS NOT NULL THEN
    IF NEW.requested_start_time < TIME '09:00'
       OR NEW.requested_start_time >= TIME '18:00'
       OR NEW.requested_end_time <= TIME '09:00'
       OR NEW.requested_end_time > TIME '18:00' THEN
      RAISE EXCEPTION 'สามารถจองเวลาได้เฉพาะช่วง 09:00 ถึง 18:00 น.';
    END IF;
    IF NEW.requested_end_time <= NEW.requested_start_time THEN
      RAISE EXCEPTION 'เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น';
    END IF;
  END IF;

  has_model_file := coalesce(trim(NEW.drive_file_url), '') <> '' OR coalesce(trim(NEW.file_path), '') <> '';
  has_slicer_file := coalesce(trim(NEW.slicer_drive_url), '') <> '' OR coalesce(trim(NEW.slicer_image_path), '') <> '';

  IF NEW.option = 'A' THEN
    IF NEW.estimated_minutes IS NULL OR NEW.estimated_minutes <= 0 THEN
      RAISE EXCEPTION 'แบบ A ต้องระบุเวลาพิมพ์เป็นนาที';
    END IF;
    -- Option A requires slicer screenshot; model file (.stl/.gcode) is optional
    IF NOT has_slicer_file THEN
      RAISE EXCEPTION 'แบบ A ต้องอัปโหลดภาพหน้าจอโปรแกรม Slicer';
    END IF;
    -- Option A always requires the student to operate the printer themselves
    NEW.print_mode := 'self';
  ELSIF NEW.option = 'B' THEN
    IF NOT has_model_file THEN
      RAISE EXCEPTION 'แบบ B ต้องอัปโหลดไฟล์ .stl';
    END IF;
    NEW.print_mode := coalesce(nullif(trim(NEW.print_mode), ''), 'self');
    IF NEW.print_mode NOT IN ('self', 'teacher') THEN
      RAISE EXCEPTION 'รูปแบบการพิมพ์ไม่ถูกต้อง';
    END IF;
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
  bangkok_start_time TIME;
BEGIN
  admin_email := lower(coalesce(auth.jwt()->>'email', NEW.approved_by, ''));

  IF NEW.option = 'A' THEN
    NEW.print_mode := 'self';
  ELSE
    NEW.print_mode := coalesce(nullif(trim(NEW.print_mode), ''), 'self');
    IF NEW.print_mode NOT IN ('self', 'teacher') THEN
      RAISE EXCEPTION 'รูปแบบการพิมพ์ไม่ถูกต้อง';
    END IF;
  END IF;

  IF NEW.requested_date IS NOT NULL
     AND EXTRACT(ISODOW FROM NEW.requested_date) IN (6, 7) THEN
    RAISE EXCEPTION 'ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้';
  END IF;

  IF (NEW.requested_start_time IS NULL) <> (NEW.requested_end_time IS NULL) THEN
    RAISE EXCEPTION 'กรุณาระบุเวลาเริ่มต้นและเวลาสิ้นสุดให้ครบถ้วน';
  END IF;

  IF NEW.requested_start_time IS NOT NULL AND NEW.requested_end_time IS NOT NULL THEN
    IF NEW.requested_start_time < TIME '09:00'
       OR NEW.requested_start_time >= TIME '18:00'
       OR NEW.requested_end_time <= TIME '09:00'
       OR NEW.requested_end_time > TIME '18:00' THEN
      RAISE EXCEPTION 'สามารถจองเวลาได้เฉพาะช่วง 09:00 ถึง 18:00 น.';
    END IF;
    IF NEW.requested_end_time <= NEW.requested_start_time THEN
      RAISE EXCEPTION 'เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น';
    END IF;
  END IF;

  IF NEW.start_time IS NOT NULL THEN
    IF EXTRACT(ISODOW FROM NEW.start_time AT TIME ZONE 'Asia/Bangkok') IN (6, 7) THEN
      RAISE EXCEPTION 'ไม่สามารถเลือกวันเสาร์และวันอาทิตย์ได้';
    END IF;
    bangkok_start_time := (NEW.start_time AT TIME ZONE 'Asia/Bangkok')::time;
    IF bangkok_start_time < TIME '09:00' OR bangkok_start_time > TIME '18:00' THEN
      RAISE EXCEPTION 'เวลาเริ่มพิมพ์ต้องอยู่ระหว่าง 09:00 ถึง 18:00 น.';
    END IF;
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
    NEW.rejected_at := coalesce(NEW.rejected_at, now());
  ELSIF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    NEW.completed_at := coalesce(NEW.completed_at, now());
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_booking_queue_public()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.booking_queue_public WHERE booking_id = OLD.id;
    RETURN OLD;
  END IF;

  INSERT INTO public.booking_queue_public (
    booking_id, term_id, student_name, student_class, project_title,
    printer_id, requested_date, requested_start_time, requested_end_time,
    print_mode, start_time, end_time, estimated_minutes, status, rejected_at, created_at
  ) VALUES (
    NEW.id, NEW.term_id, NEW.student_name, NEW.student_class, NEW.project_title,
    NEW.printer_id, NEW.requested_date, NEW.requested_start_time, NEW.requested_end_time,
    NEW.print_mode, NEW.start_time, NEW.end_time, NEW.estimated_minutes, NEW.status, NEW.rejected_at, NEW.created_at
  )
  ON CONFLICT (booking_id) DO UPDATE SET
    term_id = EXCLUDED.term_id,
    student_name = EXCLUDED.student_name,
    student_class = EXCLUDED.student_class,
    project_title = EXCLUDED.project_title,
    printer_id = EXCLUDED.printer_id,
    requested_date = EXCLUDED.requested_date,
    requested_start_time = EXCLUDED.requested_start_time,
    requested_end_time = EXCLUDED.requested_end_time,
    print_mode = EXCLUDED.print_mode,
    start_time = EXCLUDED.start_time,
    end_time = EXCLUDED.end_time,
    estimated_minutes = EXCLUDED.estimated_minutes,
    status = EXCLUDED.status,
    rejected_at = EXCLUDED.rejected_at;

  RETURN NEW;
END;
$$;

UPDATE public.booking_queue_public q
SET print_mode = b.print_mode
FROM public.bookings b
WHERE q.booking_id = b.id
  AND q.print_mode IS DISTINCT FROM b.print_mode;
