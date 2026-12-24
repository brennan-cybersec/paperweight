-- Step 8: every Sunday night (23:00 UTC), ask the price-snapshots function to save the week's prices.
-- The job proves who it is with a random secret made here and kept in Supabase Vault, so the
-- secret is never in this public repo and nobody has to type it.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'price_job_secret',
  'Sent by the weekly price job to the price-snapshots function');

create function public.is_job_secret(given text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets
    where name = 'price_job_secret' and decrypted_secret = given);
$$;
revoke all on function public.is_job_secret(text) from public, anon, authenticated;
grant execute on function public.is_job_secret(text) to service_role;

select cron.schedule('weekly-price-snapshots', '0 23 * * 0', $job$
  select net.http_post(
    url := 'https://pgcgqueoznvlocqvqluu.supabase.co/functions/v1/price-snapshots',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-job-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'price_job_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
$job$);
