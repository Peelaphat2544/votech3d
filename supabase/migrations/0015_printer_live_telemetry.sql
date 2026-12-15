-- 0015_printer_live_telemetry.sql
-- Add nullable real-time telemetry columns on public.printers for Bambu Lab LAN Monitor sync

ALTER TABLE public.printers
  ADD COLUMN IF NOT EXISTS print_progress SMALLINT,
  ADD COLUMN IF NOT EXISTS remaining_minutes INTEGER,
  ADD COLUMN IF NOT EXISTS nozzle_temp NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS bed_temp NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS current_gcode_file TEXT,
  ADD COLUMN IF NOT EXISTS bambu_state TEXT,
  ADD COLUMN IF NOT EXISTS last_telemetry_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'printers_print_progress_range'
      AND conrelid = 'public.printers'::regclass
  ) THEN
    ALTER TABLE public.printers
      ADD CONSTRAINT printers_print_progress_range
      CHECK (print_progress IS NULL OR print_progress BETWEEN 0 AND 100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'printers_remaining_minutes_nonneg'
      AND conrelid = 'public.printers'::regclass
  ) THEN
    ALTER TABLE public.printers
      ADD CONSTRAINT printers_remaining_minutes_nonneg
      CHECK (remaining_minutes IS NULL OR remaining_minutes >= 0);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.touch_printer_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_printers_touch_updated_at ON public.printers;
CREATE TRIGGER trg_printers_touch_updated_at
  BEFORE UPDATE ON public.printers
  FOR EACH ROW EXECUTE FUNCTION public.touch_printer_updated_at();
