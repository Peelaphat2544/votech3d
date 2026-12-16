-- 0016_dynamic_printers_and_projects.sql
-- 1. Dynamic printer management up to 20 printers (sequence ID, 20-printer trigger, active-booking delete guard, admin RLS)
-- 2. Optional responsible teacher on bookings
-- 3. booking_projects table with advisor teacher binding, initial seed, and bookings / booking_queue_public / usage_logs sync

-- ============================================================================
-- 1. Dynamic Printers (1..20)
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'printers_id_check'
      AND conrelid = 'public.printers'::regclass
  ) THEN
    EXECUTE 'ALTER TABLE public.printers DROP CONSTRAINT printers_id_check';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'printers_id_positive_check'
      AND conrelid = 'public.printers'::regclass
  ) THEN
    ALTER TABLE public.printers
      ADD CONSTRAINT printers_id_positive_check
      CHECK (id >= 1);
  END IF;
END $$;

CREATE SEQUENCE IF NOT EXISTS public.printers_id_seq
  AS SMALLINT
  START WITH 5
  INCREMENT BY 1
  MINVALUE 1
  NO MAXVALUE
  CACHE 1;

SELECT setval(
  'public.printers_id_seq',
  GREATEST(4, COALESCE((SELECT MAX(id) FROM public.printers), 0)),
  true
);

ALTER TABLE public.printers
  ALTER COLUMN id SET DEFAULT nextval('public.printers_id_seq'),
  ALTER COLUMN tier_label SET DEFAULT 'ทั่วไป',
  ALTER COLUMN min_minutes SET DEFAULT 1;

ALTER SEQUENCE public.printers_id_seq OWNED BY public.printers.id;
GRANT USAGE, SELECT ON SEQUENCE public.printers_id_seq TO authenticated, service_role;

-- Enforce hard limit of 20 printers
CREATE OR REPLACE FUNCTION public.enforce_max_20_printers()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  printer_count INTEGER;
BEGIN
  LOCK TABLE public.printers IN EXCLUSIVE MODE;

  NEW.name := trim(coalesce(NEW.name, ''));
  IF NEW.name = '' THEN
    RAISE EXCEPTION 'กรุณาระบุชื่อเครื่องพิมพ์';
  END IF;

  NEW.tier_label := coalesce(nullif(trim(NEW.tier_label), ''), 'ทั่วไป');
  NEW.min_minutes := GREATEST(1, coalesce(NEW.min_minutes, 1));

  SELECT COUNT(*) INTO printer_count FROM public.printers;
  IF printer_count >= 20 THEN
    RAISE EXCEPTION 'ไม่สามารถเพิ่มเครื่องพิมพ์ได้เกิน 20 เครื่อง';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_printers_enforce_max_20 ON public.printers;
CREATE TRIGGER trg_printers_enforce_max_20
  BEFORE INSERT ON public.printers
  FOR EACH ROW EXECUTE FUNCTION public.enforce_max_20_printers();

-- Validate printer name on UPDATE
CREATE OR REPLACE FUNCTION public.validate_printer_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.name := trim(coalesce(NEW.name, ''));
  IF NEW.name = '' THEN
    RAISE EXCEPTION 'กรุณาระบุชื่อเครื่องพิมพ์';
  END IF;
  NEW.tier_label := coalesce(nullif(trim(NEW.tier_label), ''), 'ทั่วไป');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_printers_validate_update ON public.printers;
CREATE TRIGGER trg_printers_validate_update
  BEFORE UPDATE ON public.printers
  FOR EACH ROW EXECUTE FUNCTION public.validate_printer_update();

-- Prevent deleting a printer that currently has active 'approved' bookings
CREATE OR REPLACE FUNCTION public.prevent_delete_printer_with_active_bookings()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.printer_id = OLD.id
      AND b.status = 'approved'
  ) THEN
    RAISE EXCEPTION 'ไม่สามารถลบเครื่องพิมพ์ที่มีคิวอนุมัติค้างอยู่ได้';
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_printers_prevent_delete_active ON public.printers;
CREATE TRIGGER trg_printers_prevent_delete_active
  BEFORE DELETE ON public.printers
  FOR EACH ROW EXECUTE FUNCTION public.prevent_delete_printer_with_active_bookings();

-- Switch bookings.printer_id FK from ON DELETE RESTRICT to ON DELETE SET NULL
-- (active 'approved' bookings are strictly guarded by trg_printers_prevent_delete_active above,
--  while historical completed/rejected bookings allow removing retired printers cleanly)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bookings_printer_id_fkey'
      AND conrelid = 'public.bookings'::regclass
  ) THEN
    EXECUTE 'ALTER TABLE public.bookings DROP CONSTRAINT bookings_printer_id_fkey';
  END IF;

  ALTER TABLE public.bookings
    ADD CONSTRAINT bookings_printer_id_fkey
    FOREIGN KEY (printer_id) REFERENCES public.printers(id) ON DELETE SET NULL;
END $$;

-- Explicit RLS policies on public.printers using TO authenticated
ALTER TABLE public.printers ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.printers TO authenticated;
GRANT ALL ON public.printers TO service_role;

DROP POLICY IF EXISTS "printers_select_psuwit" ON public.printers;
DROP POLICY IF EXISTS "printers_admin_manage" ON public.printers;
DROP POLICY IF EXISTS "printers_insert_admin" ON public.printers;
DROP POLICY IF EXISTS "printers_update_admin" ON public.printers;
DROP POLICY IF EXISTS "printers_delete_admin" ON public.printers;

CREATE POLICY "printers_select_psuwit" ON public.printers
  FOR SELECT TO authenticated
  USING (public.is_psuwit_user());

CREATE POLICY "printers_insert_admin" ON public.printers
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "printers_update_admin" ON public.printers
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "printers_delete_admin" ON public.printers
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- 2. Projects / Courses Table (`public.booking_projects`)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.booking_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  advisor_email TEXT,
  advisor_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.validate_booking_project()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  advisor_rec RECORD;
BEGIN
  NEW.name := trim(coalesce(NEW.name, ''));
  IF NEW.name = '' THEN
    RAISE EXCEPTION 'กรุณาระบุชื่อโครงการหรือรายวิชา';
  END IF;

  IF coalesce(trim(NEW.advisor_email), '') <> '' THEN
    NEW.advisor_email := lower(trim(NEW.advisor_email));
    SELECT email, full_name
      INTO advisor_rec
      FROM public.users_role
     WHERE lower(email) = NEW.advisor_email
       AND role IN ('owner', 'admin')
     LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ครูที่ปรึกษาที่เลือกต้องมีสิทธิ์ผู้ดูแลระบบ';
    END IF;

    NEW.advisor_name := coalesce(
      nullif(trim(NEW.advisor_name), ''),
      nullif(trim(advisor_rec.full_name), ''),
      advisor_rec.email
    );
  ELSE
    NEW.advisor_email := NULL;
    NEW.advisor_name := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_booking_projects_validate ON public.booking_projects;
CREATE TRIGGER trg_booking_projects_validate
  BEFORE INSERT OR UPDATE ON public.booking_projects
  FOR EACH ROW EXECUTE FUNCTION public.validate_booking_project();

ALTER TABLE public.booking_projects ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.booking_projects TO authenticated;
GRANT ALL ON public.booking_projects TO service_role;

DROP POLICY IF EXISTS "booking_projects_select_psuwit" ON public.booking_projects;
DROP POLICY IF EXISTS "booking_projects_insert_admin" ON public.booking_projects;
DROP POLICY IF EXISTS "booking_projects_update_admin" ON public.booking_projects;
DROP POLICY IF EXISTS "booking_projects_delete_admin" ON public.booking_projects;

CREATE POLICY "booking_projects_select_psuwit" ON public.booking_projects
  FOR SELECT TO authenticated
  USING (public.is_psuwit_user() AND (is_active = true OR public.is_admin()));

CREATE POLICY "booking_projects_insert_admin" ON public.booking_projects
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "booking_projects_update_admin" ON public.booking_projects
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "booking_projects_delete_admin" ON public.booking_projects
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- Seed initial example course/project idempotently
INSERT INTO public.booking_projects (name, advisor_email, advisor_name, is_active)
VALUES ('ชิ้นงานในรายวิชาออกแบบและวิทยาการคำนวณ', NULL, NULL, TRUE)
ON CONFLICT (name) DO NOTHING;

-- ============================================================================
-- 3. Bookings, Queue Mirror & usage_logs Columns + Triggers
-- ============================================================================

DO $$
BEGIN
  EXECUTE 'ALTER TABLE public.bookings ALTER COLUMN assigned_teacher_email DROP NOT NULL, ALTER COLUMN assigned_teacher_name DROP NOT NULL';
END $$;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES public.booking_projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS project_name TEXT;

CREATE INDEX IF NOT EXISTS idx_bookings_project_id
  ON public.bookings (project_id);

ALTER TABLE public.booking_queue_public
  ADD COLUMN IF NOT EXISTS project_name TEXT;

ALTER TABLE public.usage_logs
  ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES public.booking_projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS project_name TEXT;

CREATE INDEX IF NOT EXISTS idx_usage_logs_project_id
  ON public.usage_logs (project_id);

-- Update BEFORE INSERT trigger on bookings: resolve project_name & allow optional teacher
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
  project_rec RECORD;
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

  -- Resolve optional project / course selection
  IF NEW.project_id IS NOT NULL THEN
    SELECT id, name, is_active
      INTO project_rec
      FROM public.booking_projects
     WHERE id = NEW.project_id
     LIMIT 1;

    IF NOT FOUND OR NOT project_rec.is_active THEN
      RAISE EXCEPTION 'โครงการหรือรายวิชาที่เลือกไม่ได้เปิดใช้งาน';
    END IF;

    NEW.project_name := project_rec.name;
  ELSE
    NEW.project_name := NULL;
  END IF;

  -- Optional responsible teacher validation against owner/admin allowlist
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

-- Update booking_queue_public mirror trigger to include project_name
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
    project_name, printer_id, requested_date, requested_start_time, requested_end_time,
    option, print_mode, filament_type, assigned_teacher_name,
    start_time, end_time, estimated_minutes, status, rejected_at, created_at
  ) VALUES (
    NEW.id, NEW.term_id, NEW.student_name, NEW.student_class, NEW.project_title,
    NEW.project_name, NEW.printer_id, NEW.requested_date, NEW.requested_start_time, NEW.requested_end_time,
    NEW.option, NEW.print_mode, NEW.filament_type, NEW.assigned_teacher_name,
    NEW.start_time, NEW.end_time, NEW.estimated_minutes, NEW.status, NEW.rejected_at, NEW.created_at
  )
  ON CONFLICT (booking_id) DO UPDATE SET
    term_id = EXCLUDED.term_id,
    student_name = EXCLUDED.student_name,
    student_class = EXCLUDED.student_class,
    project_title = EXCLUDED.project_title,
    project_name = EXCLUDED.project_name,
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

-- Update usage_logs upsert trigger to include project_id and project_name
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
    project_title, project_id, project_name, booking_mode, print_mode,
    filament_type, filament_color, assigned_teacher_email, assigned_teacher_name,
    printer_id, estimated_minutes, final_status, completed_at, created_at, updated_at
  ) VALUES (
    NEW.term_id, resolved_term_name, NEW.id, NEW.student_email, NEW.student_name, NEW.student_class,
    NEW.project_title, NEW.project_id, NEW.project_name, mode_label, NEW.print_mode,
    NEW.filament_type, NEW.filament_color, NEW.assigned_teacher_email, NEW.assigned_teacher_name,
    NEW.printer_id, NEW.estimated_minutes, NEW.status, NEW.completed_at, NEW.created_at, now()
  )
  ON CONFLICT (booking_id) DO UPDATE SET
    term_id = EXCLUDED.term_id,
    term_name = COALESCE(EXCLUDED.term_name, public.usage_logs.term_name),
    student_email = EXCLUDED.student_email,
    student_name = EXCLUDED.student_name,
    classroom = EXCLUDED.classroom,
    project_title = EXCLUDED.project_title,
    project_id = EXCLUDED.project_id,
    project_name = EXCLUDED.project_name,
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
