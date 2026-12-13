-- 0009_reject_cleanup_and_student_history_delete.sql
-- 1. Add rejected_at TIMESTAMPTZ to bookings & booking_queue_public
-- 2. Auto-set rejected_at = now() in BEFORE UPDATE trigger when status becomes 'rejected'
-- 3. Sync rejected_at into booking_queue_public
-- 4. Allow students to delete their own inactive booking history (pending, rejected, completed, picked_up)
--    while strictly preventing deletion of 'approved' bookings

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;

ALTER TABLE public.booking_queue_public
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_bookings_rejected_at
  ON public.bookings (rejected_at)
  WHERE status = 'rejected';

-- Backfill existing rejected rows so 5-business-day cleanup works immediately
UPDATE public.bookings
   SET rejected_at = coalesce(rejected_at, created_at)
 WHERE status = 'rejected'
   AND rejected_at IS NULL;

UPDATE public.booking_queue_public q
   SET rejected_at = b.rejected_at
  FROM public.bookings b
 WHERE q.booking_id = b.id
   AND b.rejected_at IS NOT NULL
   AND q.rejected_at IS DISTINCT FROM b.rejected_at;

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
    printer_id, requested_date, start_time, end_time, estimated_minutes,
    status, rejected_at, created_at
  ) VALUES (
    NEW.id, NEW.term_id, NEW.student_name, NEW.student_class, NEW.project_title,
    NEW.printer_id, NEW.requested_date, NEW.start_time, NEW.end_time, NEW.estimated_minutes,
    NEW.status, NEW.rejected_at, NEW.created_at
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
    status = EXCLUDED.status,
    rejected_at = EXCLUDED.rejected_at;

  RETURN NEW;
END;
$$;

-- Allow students to delete their own inactive booking rows (never 'approved')
DROP POLICY IF EXISTS "bookings_delete_admin_or_owner_pending" ON public.bookings;
DROP POLICY IF EXISTS "bookings_delete_admin_or_owner_inactive" ON public.bookings;

CREATE POLICY "bookings_delete_admin_or_owner_inactive" ON public.bookings
  FOR DELETE USING (
    public.is_admin()
    OR (
      public.is_psuwit_user()
      AND user_id = auth.uid()
      AND status IN ('pending', 'rejected', 'completed', 'picked_up')
    )
  );
