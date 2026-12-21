-- Hosted pilot only; requires explicit approval to enable pg_cron in the shared project.
-- Applied together with garimpo_catalog_cache.sql in migration 20261221154220.

-- Approved pilot-only purge. Five-minute margin before the 24-hour maximum.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('luminar-garimpo-catalog-expiry', '*/5 * * * *', $purge$
  delete from luminar_garimpo_internal.catalog_pages where observed_at <= now() - interval '23 hours 55 minutes';
$purge$);
