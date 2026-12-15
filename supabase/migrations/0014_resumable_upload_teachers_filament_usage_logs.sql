-- 0014_resumable_upload_teachers_filament_usage_logs.sql
-- 1. Support multi-file Google Drive Resumable Uploads (`drive_files` JSONB, up to 10 files)
-- 2. Add responsible teacher assignment (`assigned_teacher_email`, `assigned_teacher_name`)
-- 3. Add filament type & optional color (`filament_type`, `filament_color`)
-- 4. Add teacher estimate email tracking (`estimated_print_date`, `estimated_pickup_date`, `estimate_sent_at`)
-- 5. Add student soft-hide history (`hidden_by_student`) & lock student hard-delete to `pending` only
-- 6. Add permanent `usage_logs` table with automatic sync triggers and backfill for semester-end reporting

-- 1. Extend public.bookings
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS drive_files JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS assigned_teacher_email TEXT,
  ADD COLUMN IF NOT EXISTS assigned_teacher_name TEXT,
  ADD COLUMN IF NOT EXISTS filament_type TEXT,
  ADD COLUMN IF NOT EXISTS filament_color TEXT,
  ADD COLUMN IF NOT EXISTS estimated_print_date DATE,
  ADD COLUMN IF NOT EXISTS estimated_pickup_date DATE,
  ADD COLUMN IF NOT EXISTS estimate_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS hidden_by_student BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bookings_drive_files_is_array_check'
      AND conrelid = 'public.bookings'::regclass
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_drive_files_is_array_check
      CHECK (jsonb_typeof(drive_files) = 'array');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bookings_filament_type_check'
      AND conrelid = 'public.bookings'::regclass
  ) THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_filament_type_check
      CHECK (
        filament_type IS NULL OR filament_type IN (
          'PLA',
          'PETG',
          'TPU / TPE',
          'ABS',
          'ASA',
          'Nylon / PC / PP / PEEK'
        )
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bookings_user_visible
  ON public.bookings (user_id, created_at DESC)
  WHERE hidden_by_student = false;

CREATE INDEX IF NOT EXISTS idx_bookings_assigned_teacher
  ON public.bookings (lower(assigned_teacher_email), created_at DESC);

-- 2. Extend public.booking_queue_public with privacy-safe display metadata
ALTER TABLE public.booking_queue_public
  ADD COLUMN IF NOT EXISTS option CHAR(1),
  ADD COLUMN IF NOT EXISTS filament_type TEXT,
  ADD COLUMN IF NOT EXISTS assigned_teacher_name TEXT;

UPDATE public.booking_queue_public q
   SET option = b.option,
       filament_type = b.filament_type,
       assigned_teacher_name = b.assigned_teacher_name
  FROM public.bookings b
 WHERE q.booking_id = b.id
   AND (
     q.option IS DISTINCT FROM b.option
     OR q.filament_type IS DISTINCT FROM b.filament_type
     OR q.assigned_teacher_name IS DISTINCT FROM b.assigned_teacher_name
   );

-- 3. Responsible teachers lookup RPC (SECURITY DEFINER so students can list owner/admin staff)
CREATE OR REPLACE FUNCTION public.list_responsible_teachers()
RETURNS TABLE (
  email TEXT,
  full_name TEXT,
  role TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_psuwit_user() THEN
    RAISE EXCEPTION 'อนุญาตเฉพาะบัญชี @psuwit.ac.th เท่านั้น';
  END IF;

  RETURN QUERY
  SELECT
    u.email,
    nullif(trim(coalesce(u.full_name, '')), '') AS full_name,
    u.role
  FROM public.users_role u
  WHERE u.role IN ('owner', 'admin')
  ORDER BY
    CASE WHEN u.role = 'owner' THEN 0 ELSE 1 END,
    coalesce(nullif(trim(u.full_name), ''), u.email) ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_responsible_teachers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_responsible_teachers() TO authenticated;

-- 4. Student soft-hide history RPC (never deletes rows; only hides completed/rejected items for the owner)
CREATE OR REPLACE FUNCTION public.hide_student_booking_history(
  target_booking_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  affected_count INTEGER := 0;
BEGIN
  IF NOT public.is_psuwit_user() OR auth.uid() IS NULL THEN
    RAISE EXCEPTION 'กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน';
  END IF;

  IF target_booking_id IS NOT NULL THEN
    UPDATE public.bookings
       SET hidden_by_student = TRUE
     WHERE id = target_booking_id
       AND user_id = auth.uid()
       AND status IN ('rejected', 'completed')
       AND hidden_by_student = FALSE;
  ELSE
    UPDATE public.bookings
       SET hidden_by_student = TRUE
     WHERE user_id = auth.uid()
       AND status IN ('rejected', 'completed')
       AND hidden_by_student = FALSE;
  END IF;

  GET DIAGNOSTICS affected_count = ROW_COUNT;
  RETURN affected_count;
END;
$$;

REVOKE ALL ON FUNCTION public.hide_student_booking_history(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hide_student_booking_history(UUID) TO authenticated;

-- 5. Restrict student DELETE RLS back to pending cancellations only (Admins keep full hard-delete)
DROP POLICY IF EXISTS "bookings_delete_admin_or_owner_inactive" ON public.bookings;
DROP POLICY IF EXISTS "bookings_delete_admin_or_owner_pending" ON public.bookings;

CREATE POLICY "bookings_delete_admin_or_owner_pending" ON public.bookings
  FOR DELETE USING (
    public.is_admin()
    OR (
      public.is_psuwit_user()
      AND user_id = auth.uid()
      AND status = 'pending'
    )
  );

-- 6. Update BEFORE INSERT trigger for Resumable Drive files (up to 10), teacher assignment & filament validation
CREATE OR REPLACE FUNCTION public.validate_booking_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_term_id UUID;
  has_model_file BOOLEAN := FALSE;
  has_slicer_file BOOLEAN := FALSE;
  teacher_rec RECORD;
  first_model JSONB;
  first_slicer JSONB;
BEGIN
  IF NEW.term_id IS NULL THEN
    SELECT id
      INTO active_term_id
      FROM public.academic_terms
      WHERE is_active = true
      LIMIT 1;
    NEW.term_id := active_term_id;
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

  NEW.drive_files := coalesce(NEW.drive_files, '[]'::jsonb);
  IF jsonb_typeof(NEW.drive_files) <> 'array' THEN
    RAISE EXCEPTION 'รูปแบบข้อมูลไฟล์แนบไม่ถูกต้อง';
  END IF;

  IF jsonb_array_length(NEW.drive_files) > 10 THEN
    RAISE EXCEPTION 'สามารถแนบไฟล์ได้สูงสุด 10 ไฟล์ต่อคำขอ';
  END IF;

  -- Backfill primary legacy columns from drive_files JSONB when omitted
  IF jsonb_array_length(NEW.drive_files) > 0 THEN
    SELECT elem INTO first_model
      FROM jsonb_array_elements(NEW.drive_files) AS elem
      WHERE coalesce(elem->>'kind', 'model') = 'model'
      LIMIT 1;

    SELECT elem INTO first_slicer
      FROM jsonb_array_elements(NEW.drive_files) AS elem
      WHERE elem->>'kind' = 'slicer'
      LIMIT 1;

    IF first_model IS NOT NULL THEN
      NEW.drive_file_id := coalesce(nullif(trim(NEW.drive_file_id), ''), nullif(trim(first_model->>'fileId'), ''));
      NEW.drive_file_url := coalesce(nullif(trim(NEW.drive_file_url), ''), nullif(trim(first_model->>'fileUrl'), ''));
    END IF;

    IF first_slicer IS NOT NULL THEN
      NEW.slicer_drive_file_id := coalesce(nullif(trim(NEW.slicer_drive_file_id), ''), nullif(trim(first_slicer->>'fileId'), ''));
      NEW.slicer_drive_url := coalesce(nullif(trim(NEW.slicer_drive_url), ''), nullif(trim(first_slicer->>'fileUrl'), ''));
    END IF;
  END IF;

  has_model_file :=
    coalesce(trim(NEW.drive_file_url), '') <> ''
    OR coalesce(trim(NEW.file_path), '') <> ''
    OR EXISTS (
      SELECT 1
      FROM jsonb_array_elements(NEW.drive_files) AS elem
      WHERE coalesce(elem->>'kind', 'model') = 'model'
        AND coalesce(trim(elem->>'fileId'), '') <> ''
    );

  has_slicer_file :=
    coalesce(trim(NEW.slicer_drive_url), '') <> ''
    OR coalesce(trim(NEW.slicer_image_path), '') <> ''
    OR EXISTS (
      SELECT 1
      FROM jsonb_array_elements(NEW.drive_files) AS elem
      WHERE elem->>'kind' = 'slicer'
        AND coalesce(trim(elem->>'fileId'), '') <> ''
    );

  IF NEW.option = 'A' THEN
    IF NEW.estimated_minutes IS NULL OR NEW.estimated_minutes <= 0 THEN
      RAISE EXCEPTION 'โหมดทราบเวลาพิมพ์ต้องระบุเวลาพิมพ์เป็นนาที';
    END IF;
    IF NOT has_slicer_file THEN
      RAISE EXCEPTION 'โหมดทราบเวลาพิมพ์ต้องอัปโหลดภาพหน้าจอโปรแกรม Slicer';
    END IF;
    NEW.print_mode := 'self';
  ELSIF NEW.option = 'B' THEN
    IF NOT has_model_file THEN
      RAISE EXCEPTION 'โหมดประเมินเวลาพิมพ์ต้องอัปโหลดไฟล์ .stl อย่างน้อย 1 ไฟล์';
    END IF;
    NEW.print_mode := coalesce(nullif(trim(NEW.print_mode), ''), 'self');
    IF NEW.print_mode NOT IN ('self', 'teacher') THEN
      RAISE EXCEPTION 'รูปแบบการพิมพ์ไม่ถูกต้อง';
    END IF;
  END IF;

  -- Validate responsible teacher against owner/admin allowlist when provided
  IF coalesce(trim(NEW.assigned_teacher_email), '') <> '' THEN
    NEW.assigned_teacher_email := lower(trim(NEW.assigned_teacher_email));
    SELECT email, full_name
      INTO teacher_rec
      FROM public.users_role
     WHERE lower(email) = NEW.assigned_teacher_email
       AND role IN ('owner', 'admin')
     LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ครูผู้รับผิดชอบที่เลือกไม่มีสิทธิ์ผู้ดูแลระบบ';
    END IF;

    NEW.assigned_teacher_name := coalesce(
      nullif(trim(NEW.assigned_teacher_name), ''),
      nullif(trim(teacher_rec.full_name), ''),
      teacher_rec.email
    );
  ELSE
    NEW.assigned_teacher_email := NULL;
    NEW.assigned_teacher_name := NULL;
  END IF;

  NEW.filament_type := nullif(trim(coalesce(NEW.filament_type, '')), '');
  NEW.filament_color := nullif(trim(coalesce(NEW.filament_color, '')), '');

  NEW.student_email := lower(coalesce(auth.jwt()->>'email', NEW.student_email));
  NEW.status := 'pending';
  NEW.pickup_code := public.generate_pickup_code();
  NEW.hidden_by_student := FALSE;
  NEW.printer_id := NULL;
  NEW.start_time := NULL;
  NEW.end_time := NULL;
  NEW.buffer_minutes := NULL;
  NEW.approved_by := NULL;
  NEW.reject_reason := NULL;
  NEW.rejected_at := NULL;
  NEW.completed_at := NULL;
  NEW.files_deleted_at := NULL;
  NEW.estimated_print_date := NULL;
  NEW.estimated_pickup_date := NULL;
  NEW.estimate_sent_at := NULL;
  RETURN NEW;
END;
$$;

-- 7. Update BEFORE UPDATE trigger (validate estimate dates Mon-Fri alongside existing rules)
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

  IF NEW.estimated_print_date IS NOT NULL
     AND EXTRACT(ISODOW FROM NEW.estimated_print_date) IN (6, 7) THEN
    RAISE EXCEPTION 'วันที่กำหนดพิมพ์ไม่สามารถเป็นวันเสาร์หรือวันอาทิตย์ได้';
  END IF;

  IF NEW.estimated_pickup_date IS NOT NULL
     AND EXTRACT(ISODOW FROM NEW.estimated_pickup_date) IN (6, 7) THEN
    RAISE EXCEPTION 'วันที่นัดรับชิ้นงานไม่สามารถเป็นวันเสาร์หรือวันอาทิตย์ได้';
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

-- 8. Update booking_queue_public mirror trigger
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
    option, print_mode, filament_type, assigned_teacher_name,
    start_time, end_time, estimated_minutes, status, rejected_at, created_at
  ) VALUES (
    NEW.id, NEW.term_id, NEW.student_name, NEW.student_class, NEW.project_title,
    NEW.printer_id, NEW.requested_date, NEW.requested_start_time, NEW.requested_end_time,
    NEW.option, NEW.print_mode, NEW.filament_type, NEW.assigned_teacher_name,
    NEW.start_time, NEW.end_time, NEW.estimated_minutes, NEW.status, NEW.rejected_at, NEW.created_at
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
    option = EXCLUDED.option,
    print_mode = EXCLUDED.print_mode,
    filament_type = EXCLUDED.filament_type,
    assigned_teacher_name = EXCLUDED.assigned_teacher_name,
    start_time = EXCLUDED.start_time,
    end_time = EXCLUDED.end_time,
    estimated_minutes = EXCLUDED.estimated_minutes,
    status = EXCLUDED.status,
    rejected_at = EXCLUDED.rejected_at;

  RETURN NEW;
END;
$$;

-- 9. Permanent usage_logs table for semester-end statistics & CSV export
CREATE TABLE IF NOT EXISTS public.usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  term_id UUID REFERENCES public.academic_terms(id) ON DELETE SET NULL,
  term_name TEXT,
  booking_id UUID UNIQUE REFERENCES public.bookings(id) ON DELETE SET NULL,
  student_email TEXT NOT NULL,
  student_name TEXT NOT NULL,
  classroom TEXT NOT NULL,
  project_title TEXT NOT NULL,
  booking_mode TEXT NOT NULL CHECK (booking_mode IN ('ทราบเวลาพิมพ์', 'ประเมินเวลาพิมพ์')),
  print_mode TEXT NOT NULL DEFAULT 'self' CHECK (print_mode IN ('self', 'teacher')),
  filament_type TEXT,
  filament_color TEXT,
  assigned_teacher_email TEXT,
  assigned_teacher_name TEXT,
  printer_id SMALLINT,
  estimated_minutes INTEGER,
  final_status TEXT NOT NULL CHECK (final_status IN ('pending', 'approved', 'rejected', 'completed', 'cancelled')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_usage_logs_term_created
  ON public.usage_logs (term_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_usage_logs_teacher
  ON public.usage_logs (lower(assigned_teacher_email), created_at DESC);

CREATE INDEX IF NOT EXISTS idx_usage_logs_status
  ON public.usage_logs (final_status, created_at DESC);

ALTER TABLE public.usage_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "usage_logs_admin_select" ON public.usage_logs;
CREATE POLICY "usage_logs_admin_select" ON public.usage_logs
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "usage_logs_admin_delete" ON public.usage_logs;
CREATE POLICY "usage_logs_admin_delete" ON public.usage_logs
  FOR DELETE USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.sync_usage_logs_upsert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  resolved_term_name TEXT;
  mode_label TEXT;
BEGIN
  IF NEW.term_id IS NOT NULL THEN
    SELECT name INTO resolved_term_name
      FROM public.academic_terms
     WHERE id = NEW.term_id
     LIMIT 1;
  END IF;

  mode_label := CASE WHEN NEW.option = 'A' THEN 'ทราบเวลาพิมพ์' ELSE 'ประเมินเวลาพิมพ์' END;

  INSERT INTO public.usage_logs (
    term_id, term_name, booking_id, student_email, student_name, classroom,
    project_title, booking_mode, print_mode, filament_type, filament_color,
    assigned_teacher_email, assigned_teacher_name, printer_id,
    estimated_minutes, final_status, completed_at, created_at, updated_at
  ) VALUES (
    NEW.term_id, resolved_term_name, NEW.id, NEW.student_email, NEW.student_name, NEW.student_class,
    NEW.project_title, mode_label, NEW.print_mode, NEW.filament_type, NEW.filament_color,
    NEW.assigned_teacher_email, NEW.assigned_teacher_name, NEW.printer_id,
    NEW.estimated_minutes, NEW.status, NEW.completed_at, NEW.created_at, now()
  )
  ON CONFLICT (booking_id) DO UPDATE SET
    term_id = EXCLUDED.term_id,
    term_name = COALESCE(EXCLUDED.term_name, public.usage_logs.term_name),
    student_email = EXCLUDED.student_email,
    student_name = EXCLUDED.student_name,
    classroom = EXCLUDED.classroom,
    project_title = EXCLUDED.project_title,
    booking_mode = EXCLUDED.booking_mode,
    print_mode = EXCLUDED.print_mode,
    filament_type = EXCLUDED.filament_type,
    filament_color = EXCLUDED.filament_color,
    assigned_teacher_email = EXCLUDED.assigned_teacher_email,
    assigned_teacher_name = EXCLUDED.assigned_teacher_name,
    printer_id = EXCLUDED.printer_id,
    estimated_minutes = EXCLUDED.estimated_minutes,
    final_status = EXCLUDED.final_status,
    completed_at = EXCLUDED.completed_at,
    updated_at = now();

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_usage_logs_before_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status = 'pending' THEN
    UPDATE public.usage_logs
       SET final_status = 'cancelled',
           updated_at = now()
     WHERE booking_id = OLD.id;
  ELSE
    UPDATE public.usage_logs
       SET updated_at = now()
     WHERE booking_id = OLD.id;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_usage_logs_upsert ON public.bookings;
CREATE TRIGGER trg_sync_usage_logs_upsert
  AFTER INSERT OR UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.sync_usage_logs_upsert();

DROP TRIGGER IF EXISTS trg_sync_usage_logs_before_delete ON public.bookings;
CREATE TRIGGER trg_sync_usage_logs_before_delete
  BEFORE DELETE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.sync_usage_logs_before_delete();

-- Backfill existing bookings into usage_logs idempotently
INSERT INTO public.usage_logs (
  term_id, term_name, booking_id, student_email, student_name, classroom,
  project_title, booking_mode, print_mode, filament_type, filament_color,
  assigned_teacher_email, assigned_teacher_name, printer_id,
  estimated_minutes, final_status, completed_at, created_at, updated_at
)
SELECT
  b.term_id,
  t.name,
  b.id,
  b.student_email,
  b.student_name,
  b.student_class,
  b.project_title,
  CASE WHEN b.option = 'A' THEN 'ทราบเวลาพิมพ์' ELSE 'ประเมินเวลาพิมพ์' END,
  b.print_mode,
  b.filament_type,
  b.filament_color,
  b.assigned_teacher_email,
  b.assigned_teacher_name,
  b.printer_id,
  b.estimated_minutes,
  b.status,
  b.completed_at,
  b.created_at,
  now()
FROM public.bookings b
LEFT JOIN public.academic_terms t ON t.id = b.term_id
ON CONFLICT (booking_id) DO NOTHING;
