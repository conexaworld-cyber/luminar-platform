-- Isolated proposal. No automatic policy enablement or hosted migration.
create schema luminar_shopee_quota_internal;
revoke all on schema luminar_shopee_quota_internal from public, anon, authenticated, service_role;
grant usage on schema luminar_shopee_quota_internal to service_role;

create table luminar_shopee_quota_internal.app_policies (
  app_fingerprint text primary key check (app_fingerprint ~ '^[a-f0-9]{64}$'),
  max_requests integer not null default 6000 check (max_requests between 1 and 6000),
  enabled boolean not null default false
);
create table luminar_shopee_quota_internal.attempts (
  id uuid primary key default gen_random_uuid(),
  app_fingerprint text not null references luminar_shopee_quota_internal.app_policies(app_fingerprint),
  reserved_at timestamptz not null
);
create index shopee_app_quota_attempt_window
  on luminar_shopee_quota_internal.attempts(app_fingerprint, reserved_at);
alter table luminar_shopee_quota_internal.app_policies enable row level security;
alter table luminar_shopee_quota_internal.attempts enable row level security;
revoke all on luminar_shopee_quota_internal.app_policies, luminar_shopee_quota_internal.attempts
  from public, anon, authenticated, service_role;

-- Server-only RPC: one short transaction serialized per AppID (not per user
-- or during network I/O). No raw AppID, query, user ID, secret or credit data.
create function luminar_shopee_quota_internal.reserve_attempt(p_app_fingerprint text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  v_max integer;
  v_now timestamptz;
  v_cutoff timestamptz;
begin
  if p_app_fingerprint is null or p_app_fingerprint !~ '^[a-f0-9]{64}$'
    or current_setting('transaction_isolation') <> 'read committed' then return false;
  end if;
  -- The VOLATILE function in READ COMMITTED sees committed sibling attempts
  -- after acquiring this lock; the caller cannot supply the clock or allowance.
  select max_requests into v_max
    from luminar_shopee_quota_internal.app_policies
    where app_fingerprint = p_app_fingerprint and enabled
    for update;
  if not found then return false; end if;
  v_now := clock_timestamp();
  -- Rolling hour plus 30s dispatch/network margin; conservative, not a
  -- guarantee of provider arrival time or outside-runtime usage.
  v_cutoff := v_now - interval '3630 seconds';
  delete from luminar_shopee_quota_internal.attempts
    where app_fingerprint = p_app_fingerprint and reserved_at <= v_cutoff;
  if (select count(*) from luminar_shopee_quota_internal.attempts
      where app_fingerprint = p_app_fingerprint) >= v_max then return false; end if;
  insert into luminar_shopee_quota_internal.attempts(app_fingerprint, reserved_at)
    values (p_app_fingerprint, v_now);
  return true;
end $$;
revoke all on function luminar_shopee_quota_internal.reserve_attempt(text)
  from public, anon, authenticated, service_role;
grant execute on function luminar_shopee_quota_internal.reserve_attempt(text) to service_role;

create function public.reserve_shopee_app_request(p_app_fingerprint text)
returns boolean language sql volatile security invoker set search_path = '' as $$
  select luminar_shopee_quota_internal.reserve_attempt(p_app_fingerprint)
$$;
revoke all on function public.reserve_shopee_app_request(text)
  from public, anon, authenticated, service_role;
grant execute on function public.reserve_shopee_app_request(text) to service_role;
