-- Daily barcode refresh: pg_cron calls the barcode-sync Edge Function through pg_net.
-- The project URL and the cron secret live in Supabase Vault (names below), never in this file.
-- They are set once with vault.create_secret(...) outside of git. See supabase/README.md.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'barcode-sync-daily',
  '17 9 * * *', -- 09:17 UTC every day, a quiet time for Open Food Facts
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/barcode-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'barcode_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
  $$
);
