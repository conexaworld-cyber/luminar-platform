-- Retention cleanup for the dedicated Luminar cache. No API calls or user rows.
create extension if not exists pg_cron;

select cron.schedule(
  'luminar_garimpo_cache_cleanup',
  '*/5 * * * *',
  $job$
    delete from luminar_garimpo_internal.catalog_pages
      where observed_at <= now() - interval '23 hours 50 minutes';
    delete from cron.job_run_details
      where jobid = (select jobid from cron.job where jobname = 'luminar_garimpo_cache_cleanup')
        and end_time < now() - interval '7 days';
  $job$
);
