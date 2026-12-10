-- Memochi — scheduled jobs (pg_cron + pg_net).
-- Before running this, store two secrets in Vault (SQL editor):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<a long random string>', 'cron_secret');
-- and give the Edge Functions the same value: supabase secrets set CRON_SECRET=<same string>
-- pg_cron runs in UTC: 00:05 Kuala Lumpur = 16:05 UTC the day before.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.call_function(fn text)
returns void language sql security definer set search_path = public as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/' || fn,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
$$;
revoke execute on function public.call_function(text) from public, anon, authenticated;

select cron.schedule('memochi-send-reminders', '* * * * *', $$ select public.call_function('send-reminders') $$);
select cron.schedule('memochi-fx-daily',       '5 16 * * *', $$ select public.call_function('fx-daily') $$);
select cron.schedule('memochi-post-recurring', '10 16 * * *', $$ select public.call_function('post-recurring') $$);
