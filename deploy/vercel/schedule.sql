-- Run in Supabase's SQL editor, once the site works. Vercel's free plan can start work
-- only once a day, so Supabase asks the app instead. Times are in UTC.
--
-- First, under Integrations, turn on Cron and Vault, and add a Vault secret named
-- weddings_cron with the same value as CRON_SECRET. Then change the address below.
-- It's safe to run this again: each schedule replaces the one with its name.

create extension if not exists pg_net;

create or replace function public.ask_weddings(job text) returns bigint
language sql security invoker set search_path = ''
as $$
  select net.http_post(
    url := 'https://weddings.example.com/api/v1/jobs/' || job,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        select decrypted_secret from vault.decrypted_secrets where name = 'weddings_cron'
      )
    ),
    timeout_milliseconds := 290000
  );
$$;
revoke all on function public.ask_weddings(text) from public, anon, authenticated;

-- Emails about what people have missed.
select cron.schedule('weddings-emails', '*/5 * * * *', $$select public.ask_weddings('emails')$$);
-- 3 in the morning, Indian time.
select cron.schedule('weddings-erase', '30 21 * * *', $$select public.ask_weddings('erase')$$);
-- Cron keeps a record of every run. A week of them is plenty.
select cron.schedule('weddings-tidy', '0 20 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$);
