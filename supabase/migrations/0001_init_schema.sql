-- 0001_init_schema.sql
-- Core schema, integrity triggers, and privacy-safe Realtime queue mirror

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User Roles (@psuwit.ac.th strictly enforced)
CREATE TABLE public.users_role (
  email TEXT PRIMARY KEY CHECK (lower(email) LIKE '%@psuwit.ac.th'),
  user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('admin', 'student')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sync new auth.users into users_role & reject non-@psuwit.ac.th accounts
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_email TEXT;
BEGIN
  user_email := lower(coalesce(NEW.email, ''));
  IF user_email NOT LIKE '%@psuwit.ac.th' THEN
    RAISE EXCEPTION 'อนุญาตเฉพาะบัญชี @psuwit.ac.th เท่านั้น';
  END IF;

  INSERT INTO public.users_role (email, user_id, full_name, role)
  VALUES (
    user_email,
    NEW.id,
    coalesce(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    'student'
  )
  ON CONFLICT (email) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        full_name = CASE
          WHEN coalesce(public.users_role.full_name, '') = '' THEN EXCLUDED.full_name
          ELSE public.users_role.full_name
        END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Academic Terms
CREATE TABLE public.academic_terms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT academic_terms_date_order CHECK (end_date >= start_date)
);

-- At most one active term at a time
CREATE UNIQUE INDEX idx_academic_terms_single_active
  ON public.academic_terms (is_active)
  WHERE is_active = true;

CREATE OR REPLACE FUNCTION public.set_active_term(target_term_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.academic_terms SET is_active = false WHERE is_active = true;
  UPDATE public.academic_terms SET is_active = true WHERE id = target_term_id;
END;
$$;

-- 3. Printers (1-2: <=2h, 3: 2-5h, 4: >5h)
CREATE TABLE public.printers (
  id SMALLINT PRIMARY KEY CHECK (id BETWEEN 1 AND 4),
  name TEXT NOT NULL,
  tier_label TEXT NOT NULL,
  min_minutes INTEGER NOT NULL CHECK (min_minutes >= 1),
  max_minutes INTEGER,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'printing', 'maintenance')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Bookings
CREATE TABLE public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  student_email TEXT NOT NULL CHECK (lower(student_email) LIKE '%@psuwit.ac.th'),
  student_name TEXT NOT NULL,
  student_class TEXT NOT NULL,
  project_title TEXT NOT NULL,
  term_id UUID NOT NULL REFERENCES public.academic_terms(id) ON DELETE RESTRICT,
  option CHAR(1) NOT NULL CHECK (option IN ('A', 'B')),
  estimated_minutes INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes > 0),
  notes TEXT,
  file_path TEXT,
  slicer_image_path TEXT,
  files_deleted_at TIMESTAMPTZ,
  printer_id SMALLINT REFERENCES public.printers(id) ON DELETE RESTRICT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  buffer_minutes SMALLINT CHECK (buffer_minutes IS NULL OR buffer_minutes BETWEEN 15 AND 30),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  reject_reason TEXT,
  approved_by TEXT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_bookings_term_status ON public.bookings (term_id, status);
CREATE INDEX idx_bookings_user_id ON public.bookings (user_id);
CREATE INDEX idx_bookings_printer_schedule ON public.bookings (printer_id, start_time, end_time)
  WHERE status = 'approved';

-- Validate active term & Option A/B requirements on INSERT
CREATE OR REPLACE FUNCTION public.validate_booking_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  term_rec RECORD;
  bangkok_today DATE;
BEGIN
  bangkok_today := (now() AT TIME ZONE 'Asia/Bangkok')::date;

  SELECT id, start_date, end_date, is_active
    INTO term_rec
    FROM public.academic_terms
    WHERE id = NEW.term_id;

  IF NOT FOUND OR NOT term_rec.is_active THEN
    RAISE EXCEPTION 'ไม่สามารถจองได้: ภาคเรียนที่เลือกไม่ได้เปิดใช้งาน';
  END IF;

  IF bangkok_today < term_rec.start_date OR bangkok_today > term_rec.end_date THEN
    RAISE EXCEPTION 'ไม่สามารถจองได้: อยู่นอกช่วงวันที่เปิดรับจองของภาคเรียนปัจจุบัน';
  END IF;

  IF NEW.option = 'A' THEN
    IF NEW.estimated_minutes IS NULL OR NEW.estimated_minutes <= 0 THEN
      RAISE EXCEPTION 'แบบ A ต้องระบุเวลาพิมพ์โดยประมาณ (นาที)';
    END IF;
    IF coalesce(NEW.file_path, '') = '' OR coalesce(NEW.slicer_image_path, '') = '' THEN
      RAISE EXCEPTION 'แบบ A ต้องอัปโหลดทั้งไฟล์โมเดล (.stl/.gcode) และภาพ Slicer';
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

CREATE TRIGGER trg_bookings_before_insert
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.validate_booking_insert();

-- Handle admin approval, auto end_time (+ 15-30m buffer), overlap check, and completion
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

  IF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' THEN
    IF NEW.printer_id IS NULL OR NEW.start_time IS NULL OR NEW.estimated_minutes IS NULL OR NEW.estimated_minutes <= 0 THEN
      RAISE EXCEPTION 'การอนุมัติต้องระบุเครื่องพิมพ์ เวลาเริ่ม และเวลาพิมพ์ (นาที)';
    END IF;

    buf_mins := coalesce(NEW.buffer_minutes, 15);
    IF buf_mins < 15 OR buf_mins > 30 THEN
      RAISE EXCEPTION 'เวลาเผื่อ (buffer) ต้องอยู่ระหว่าง 15 ถึง 30 นาที';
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

CREATE TRIGGER trg_bookings_before_update
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.handle_booking_update();

-- 5. Privacy-Safe Public Queue Mirror (excludes file_path, slicer_image_path, notes, reject_reason, student_email)
CREATE TABLE public.booking_queue_public (
  booking_id UUID PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  term_id UUID NOT NULL REFERENCES public.academic_terms(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  student_class TEXT NOT NULL,
  project_title TEXT NOT NULL,
  printer_id SMALLINT REFERENCES public.printers(id) ON DELETE SET NULL,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  estimated_minutes INTEGER,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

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
    printer_id, start_time, end_time, estimated_minutes, status, created_at
  ) VALUES (
    NEW.id, NEW.term_id, NEW.student_name, NEW.student_class, NEW.project_title,
    NEW.printer_id, NEW.start_time, NEW.end_time, NEW.estimated_minutes, NEW.status, NEW.created_at
  )
  ON CONFLICT (booking_id) DO UPDATE SET
    term_id = EXCLUDED.term_id,
    student_name = EXCLUDED.student_name,
    student_class = EXCLUDED.student_class,
    project_title = EXCLUDED.project_title,
    printer_id = EXCLUDED.printer_id,
    start_time = EXCLUDED.start_time,
    end_time = EXCLUDED.end_time,
    estimated_minutes = EXCLUDED.estimated_minutes,
    status = EXCLUDED.status;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_booking_queue_public
  AFTER INSERT OR UPDATE OR DELETE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.sync_booking_queue_public();

-- Enable Realtime on printers, academic_terms, and privacy-safe booking_queue_public
ALTER PUBLICATION supabase_realtime ADD TABLE public.printers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.academic_terms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.booking_queue_public;
