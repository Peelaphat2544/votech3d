-- 0003_webhooks_and_cron.sql
-- pg_net webhook for bookings INSERT -> notify-line-broadcast
-- pg_cron daily 00:00 Asia/Bangkok (17:00 UTC) -> cleanup-retention

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Configure secrets in Supabase Vault (recommended for hosted Supabase):
--   SELECT vault.create_secret('https://<project-ref>.supabase.co', 'supabase_url');
--   SELECT vault.create_secret('<WEBHOOK_SECRET>', 'webhook_secret');
--   SELECT vault.create_secret('<CRON_SECRET>', 'cron_secret');
--
-- Or for local Postgres development:
--   ALTER DATABASE postgres SET app.settings.supabase_url = 'http://host.docker.internal:54321';
--   ALTER DATABASE postgres SET app.settings.webhook_secret = '<WEBHOOK_SECRET>';
--   ALTER DATABASE postgres SET app.settings.cron_secret = '<CRON_SECRET>';

CREATE OR REPLACE FUNCTION public.notify_line_on_booking_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  base_url TEXT;
  secret TEXT;
  fn_url TEXT;
BEGIN
  BEGIN
    SELECT nullif(trim(decrypted_secret), '')
      INTO base_url
      FROM vault.decrypted_secrets
     WHERE name = 'supabase_url'
     LIMIT 1;

    SELECT nullif(trim(decrypted_secret), '')
      INTO secret
      FROM vault.decrypted_secrets
     WHERE name = 'webhook_secret'
     LIMIT 1;
  EXCEPTION
    WHEN undefined_table OR invalid_schema_name THEN
      base_url := NULL;
      secret := NULL;
  END;

  base_url := COALESCE(base_url, nullif(trim(current_setting('app.settings.supabase_url', true)), ''));
  secret := COALESCE(secret, nullif(trim(current_setting('app.settings.webhook_secret', true)), ''));

  IF base_url IS NOT NULL AND secret IS NOT NULL THEN
    fn_url := rtrim(base_url, '/') || '/functions/v1/notify-line-broadcast';

    PERFORM net.http_post(
      url := fn_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-webhook-secret', secret
      ),
      body := jsonb_build_object(
        'type', 'INSERT',
        'table', 'bookings',
        'schema', 'public',
        'record', row_to_json(NEW)
      )
    );
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_line_on_booking_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notify_line_on_booking_insert ON public.bookings;
CREATE TRIGGER trg_notify_line_on_booking_insert
  AFTER INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.notify_line_on_booking_insert();

-- Daily 00:00 Asia/Bangkok = 17:00 UTC
SELECT cron.schedule(
  'cleanup-3d-bookings-daily',
  '0 17 * * *',
  $$
  SELECT net.http_post(
    url := rtrim(cfg.base_url, '/') || '/functions/v1/cleanup-retention',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', cfg.cron_secret
    ),
    body := '{}'::jsonb
  )
  FROM (
    SELECT
      COALESCE(
        (SELECT nullif(trim(decrypted_secret), '') FROM vault.decrypted_secrets WHERE name = 'supabase_url' LIMIT 1),
        nullif(trim(current_setting('app.settings.supabase_url', true)), '')
      ) AS base_url,
      COALESCE(
        (SELECT nullif(trim(decrypted_secret), '') FROM vault.decrypted_secrets WHERE name = 'cron_secret' LIMIT 1),
        nullif(trim(current_setting('app.settings.cron_secret', true)), '')
      ) AS cron_secret
  ) AS cfg
  WHERE cfg.base_url IS NOT NULL
    AND cfg.cron_secret IS NOT NULL;
  $$
);
