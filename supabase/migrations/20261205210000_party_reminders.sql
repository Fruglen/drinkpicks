-- Party reminders, each sent once per party: the host's day-before note (bottles still needed) and the
-- guests' "Today" note. pg_cron calls the party-reminders Edge Function every hour, like barcode-sync,
-- with the same project URL and cron secret from Supabase Vault.
alter table public.invites
  add column day_before_sent_at timestamptz,
  add column party_today_sent_at timestamptz;

select cron.schedule(
  'party-reminders-hourly',
  '5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/party-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'barcode_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
