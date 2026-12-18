-- Server-owned fixed-window limits for hub actions. No active policies are seeded.
create table public.workspace_hub_action_rate_policies (
  hub_key text not null check (hub_key in ('seller', 'affiliate')),
  action_key text not null check (action_key ~ '^[a-z][a-z0-9._-]{2,119}$'),
  version integer not null check (version > 0),
  max_requests integer not null check (max_requests between 1 and 10000),
  window_seconds integer not null check (window_seconds between 1 and 86400),
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (hub_key, action_key, version),
  constraint workspace_hub_action_rate_period check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create unique index workspace_hub_action_rate_policies_one_active
  on public.workspace_hub_action_rate_policies (hub_key, action_key)
  where is_active;

create table public.workspace_hub_action_rate_buckets (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  hub_key text not null,
  action_key text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  request_count integer not null check (request_count > 0),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (workspace_id, hub_key, action_key, user_id, window_start)
);

create table public.workspace_hub_action_rate_attempts (
  request_id uuid primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  hub_key text not null,
  action_key text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  created_at timestamptz not null default pg_catalog.now()
);

create index workspace_hub_action_rate_buckets_updated_idx
  on public.workspace_hub_action_rate_buckets (updated_at);

alter table public.workspace_hub_action_rate_policies enable row level security;
alter table public.workspace_hub_action_rate_buckets enable row level security;
alter table public.workspace_hub_action_rate_attempts enable row level security;

revoke all on table public.workspace_hub_action_rate_policies from public, anon, authenticated;
revoke all on table public.workspace_hub_action_rate_buckets from public, anon, authenticated;
revoke all on table public.workspace_hub_action_rate_attempts from public, anon, authenticated;
grant all on table public.workspace_hub_action_rate_policies to service_role;
grant all on table public.workspace_hub_action_rate_buckets to service_role;
grant all on table public.workspace_hub_action_rate_attempts to service_role;

create or replace function public.consume_hub_action_rate_limit(
  p_workspace_id uuid,
  p_hub_key text,
  p_action_key text,
  p_request_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_policy public.workspace_hub_action_rate_policies%rowtype;
  v_window_start timestamptz;
  v_existing public.workspace_hub_action_rate_attempts%rowtype;
  v_request_count integer;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'Authentication required';
  end if;
  if p_workspace_id is null or p_hub_key is null or p_hub_key not in ('seller', 'affiliate')
     or p_action_key is null
     or p_action_key !~ '^[a-z][a-z0-9._-]{2,119}$'
     or p_request_id is null then
    raise exception using errcode = '22023', message = 'Invalid hub action rate-limit input';
  end if;
  if not exists (
    select 1 from auth.users as u
    where u.id = v_user_id and u.email_confirmed_at is not null
      and coalesce(u.is_anonymous, true) = false
  ) then
    raise exception using errcode = '42501', message = 'A confirmed account is required';
  end if;
  if not exists (
    select 1 from public.workspace_members as wm
    where wm.workspace_id = p_workspace_id and wm.user_id = v_user_id
      and wm.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'Active workspace membership is required';
  end if;

  select * into v_policy
  from public.workspace_hub_action_rate_policies as policy
  where policy.hub_key = p_hub_key
    and policy.action_key = p_action_key
    and policy.is_active = true
    and (policy.starts_at is null or policy.starts_at <= pg_catalog.now())
    and (policy.ends_at is null or policy.ends_at > pg_catalog.now())
  for share;

  if not found then
    raise exception using errcode = '42501', message = 'Hub action rate policy is not active';
  end if;

  v_window_start := pg_catalog.to_timestamp(
    (pg_catalog.floor(extract(epoch from pg_catalog.now()) / v_policy.window_seconds)
      * v_policy.window_seconds)::double precision
  );

  select * into v_existing
  from public.workspace_hub_action_rate_attempts as attempt
  where attempt.request_id = p_request_id
  for update;
  if found then
    if v_existing.workspace_id <> p_workspace_id
       or v_existing.hub_key <> p_hub_key
       or v_existing.action_key <> p_action_key
       or v_existing.user_id <> v_user_id
       or v_existing.window_start <> v_window_start then
      raise exception using errcode = '22023', message = 'Rate-limit request id was already used with different input';
    end if;
    return true;
  end if;

  insert into public.workspace_hub_action_rate_attempts (
    request_id, workspace_id, hub_key, action_key, user_id, window_start
  ) values (
    p_request_id, p_workspace_id, p_hub_key, p_action_key, v_user_id, v_window_start
  );

  insert into public.workspace_hub_action_rate_buckets (
    workspace_id, hub_key, action_key, user_id, window_start, request_count
  ) values (
    p_workspace_id, p_hub_key, p_action_key, v_user_id, v_window_start, 1
  )
  on conflict (workspace_id, hub_key, action_key, user_id, window_start)
  do update set
    request_count = public.workspace_hub_action_rate_buckets.request_count + 1,
    updated_at = pg_catalog.now()
  where public.workspace_hub_action_rate_buckets.request_count < v_policy.max_requests
  returning request_count into v_request_count;

  if not found then
    delete from public.workspace_hub_action_rate_attempts
    where request_id = p_request_id;
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.consume_hub_action_rate_limit(uuid, text, text, uuid)
  from public, anon, service_role;
grant execute on function public.consume_hub_action_rate_limit(uuid, text, text, uuid)
  to authenticated;

comment on table public.workspace_hub_action_rate_policies is
  'Versioned server-owned fixed-window rate policies. No active policies are seeded by migrations.';
comment on table public.workspace_hub_action_rate_buckets is
  'Atomic fixed-window request counters scoped to workspace, hub action and authenticated user.';
comment on table public.workspace_hub_action_rate_attempts is
  'Idempotency records for allowed rate-limit requests; denied requests are not retained.';
comment on function public.consume_hub_action_rate_limit(uuid, text, text, uuid) is
  'Consumes one server-owned rate-limit slot. Missing or expired policies fail closed; repeated request IDs are idempotent.';
