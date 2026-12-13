-- 0007_pickup_code.sql
-- 1. Add private pickup_code column to public.bookings (never exposed in booking_queue_public)
-- 2. Auto-generate V3D-XXXX pickup_code when an admin approves a booking
-- 3. Add admin RPC complete_booking_with_code() to verify the pickup code before completing

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS pickup_code TEXT;

CREATE OR REPLACE FUNCTION public.generate_pickup_code()
RETURNS TEXT
LANGUAGE sql
VOLATILE
AS $$
  SELECT 'V3D-' || lpad(floor(random() * 10000)::int::text, 4, '0');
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
    NEW.pickup_code := coalesce(nullif(trim(NEW.pickup_code), ''), public.generate_pickup_code());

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

    IF input_norm = '' OR (input_norm <> expected_norm AND input_norm <> right(expected_norm, 4)) THEN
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
