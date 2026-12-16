-- 0017_unity_monitor_printer_fields.sql
-- Add Unity Monitor metadata columns (display_name, order_index, model, connection_info, enabled, created_at)
-- and enforce minimum 1 printer alongside existing maximum 20 printers cap.

ALTER TABLE public.printers
  ADD COLUMN IF NOT EXISTS display_name TEXT,
  ADD COLUMN IF NOT EXISTS order_index INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS model TEXT DEFAULT 'Bambu Lab',
  ADD COLUMN IF NOT EXISTS connection_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE public.printers
   SET display_name = COALESCE(NULLIF(trim(display_name), ''), name)
 WHERE display_name IS NULL OR trim(display_name) = '';

WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY order_index ASC, id ASC) AS rn
  FROM public.printers
)
UPDATE public.printers p
   SET order_index = ordered.rn
  FROM ordered
 WHERE p.id = ordered.id;

-- Prevent deleting the last remaining printer or a printer currently printing
CREATE OR REPLACE FUNCTION public.prevent_delete_printer_with_active_bookings()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  remaining_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO remaining_count FROM public.printers WHERE id <> OLD.id;
  IF remaining_count < 1 THEN
    RAISE EXCEPTION 'ต้องมีเครื่องพิมพ์ในระบบอย่างน้อย 1 เครื่อง';
  END IF;

  IF OLD.status = 'printing' THEN
    RAISE EXCEPTION 'ไม่สามารถลบเครื่องพิมพ์ที่กำลังพิมพ์งานอยู่ได้';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.printer_id = OLD.id
      AND b.status = 'approved'
  ) THEN
    RAISE EXCEPTION 'ไม่สามารถลบเครื่องพิมพ์ที่มีคิวอนุมัติค้างอยู่ได้';
  END IF;

  UPDATE public.bookings
     SET printer_id = NULL
   WHERE printer_id = OLD.id
     AND status <> 'approved';

  RETURN OLD;
END;
$$;
