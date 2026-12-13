-- 0005_google_drive_columns.sql
-- Add Google Drive file metadata columns to public.bookings and update BEFORE INSERT validation
-- so bookings can store Drive links (while retaining backwards compatibility with legacy Storage paths)

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS drive_file_id TEXT,
  ADD COLUMN IF NOT EXISTS drive_file_url TEXT,
  ADD COLUMN IF NOT EXISTS slicer_drive_file_id TEXT,
  ADD COLUMN IF NOT EXISTS slicer_drive_url TEXT;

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
  RETURN NEW;
END;
$$;
