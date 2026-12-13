-- 0004_allow_anyday_no_weekends.sql
-- 1. Allow bookings any day (remove academic_terms date-range lock & make term_id nullable with active-term auto-attach)
-- 2. Add requested_date DATE and strictly block Saturday/Sunday (Asia/Bangkok) on INSERT and UPDATE

ALTER TABLE public.bookings
  ALTER COLUMN term_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS requested_date DATE;

ALTER TABLE public.booking_queue_public
  ALTER COLUMN term_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS requested_date DATE;

-- Validate booking INSERT: no semester date lock, auto-attach active term if available, block Sat/Sun
CREATE OR REPLACE FUNCTION public.validate_booking_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_term_id UUID;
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

  IF NEW.option = 'A' THEN
    IF NEW.estimated_minutes IS NULL OR NEW.estimated_minutes <= 0 THEN
      RAISE EXCEPTION 'แบบ A ต้องระบุเวลาพิมพ์เป็นนาที';
    END IF;
    IF coalesce(NEW.file_path, '') = '' OR coalesce(NEW.slicer_image_path, '') = '' THEN
      RAISE EXCEPTION 'แบบ A ต้องอัปโหลดทั้งไฟล์โมเดลและภาพ Slicer';
    END IF;
  ELSIF NEW.option = 'B' THEN
    IF coalesce(NEW.file_path, '') = '' THEN
      RAISE EXCEPTION 'แบบ B ต้องอัปโหลดไฟล์ .stl';
    END IF;
    -- notes is optional for Option B
  END IF;

  NEW.student_email := lower(coalesce(auth.jwt()->>'email', NEW.student_email));
  NEW.status := 'pending';
  RETURN NEW;
END;
$$;

-- Handle admin approval, auto end_time (+ 15-30m buffer), overlap check, completion, and block Sat/Sun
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

-- Keep privacy-safe public queue mirror synced with nullable term_id and requested_date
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
    printer_id, requested_date, start_time, end_time, estimated_minutes, status, created_at
  ) VALUES (
    NEW.id, NEW.term_id, NEW.student_name, NEW.student_class, NEW.project_title,
    NEW.printer_id, NEW.requested_date, NEW.start_time, NEW.end_time, NEW.estimated_minutes, NEW.status, NEW.created_at
  )
  ON CONFLICT (booking_id) DO UPDATE SET
    term_id = EXCLUDED.term_id,
    student_name = EXCLUDED.student_name,
    student_class = EXCLUDED.student_class,
    project_title = EXCLUDED.project_title,
    printer_id = EXCLUDED.printer_id,
    requested_date = EXCLUDED.requested_date,
    start_time = EXCLUDED.start_time,
    end_time = EXCLUDED.end_time,
    estimated_minutes = EXCLUDED.estimated_minutes,
    status = EXCLUDED.status;

  RETURN NEW;
END;
$$;
