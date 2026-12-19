-- Switch the Affiliate video default to exactly 8 seconds.
-- Keep the existing provisional per-generation credit units unchanged until provider
-- billing is measured; duration is not assumed to map linearly to provider cost.

update public.hub_plan_catalog
set features = pg_catalog.jsonb_set(
      pg_catalog.coalesce(features, '{}'::jsonb),
      '{video_duration_seconds}',
      '8'::jsonb,
      true
    ),
    updated_at = pg_catalog.now()
where hub_key = 'affiliate';

alter table public.hub_plan_catalog
  add constraint hub_plan_catalog_affiliate_video_duration
  check (
    hub_key <> 'affiliate'
    or features ->> 'video_duration_seconds' = '8'
  );

do $$
declare
  v_affiliate_plans integer;
begin
  select count(*)::integer
    into v_affiliate_plans
  from public.hub_plan_catalog
  where hub_key = 'affiliate'
    and features ->> 'video_duration_seconds' = '8';

  if v_affiliate_plans <> 3 then
    raise exception 'Expected 3 Affiliate plans with exactly 8-second videos; found %', v_affiliate_plans;
  end if;
end;
$$;

comment on constraint hub_plan_catalog_affiliate_video_duration
on public.hub_plan_catalog is
  'Affiliate video generation standard is exactly 8 seconds. Other hubs may define their own media duration policy.';
