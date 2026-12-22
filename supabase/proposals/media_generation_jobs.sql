-- ROLLBACK-ONLY PROPOSAL. No hosted migration, caller or provider enabled.
-- ADR: docs/MEDIA_GENERATION_JOB_CONTRACT.md.
create schema luminar_media_internal;
revoke all on schema luminar_media_internal from public, anon, authenticated, service_role;
grant usage on schema luminar_media_internal to service_role;

create table luminar_media_internal.release_gates (
  action_key text primary key check (action_key in ('affiliate.shopee.image.generate','affiliate.shopee.video.grok_lite.generate','affiliate.shopee.video.minimax.generate')),
  enabled boolean not null default false
);
insert into luminar_media_internal.release_gates(action_key) values
 ('affiliate.shopee.image.generate'), ('affiliate.shopee.video.grok_lite.generate'), ('affiliate.shopee.video.minimax.generate');

create table luminar_media_internal.jobs (
  job_key text primary key check (job_key ~ '^[a-f0-9]{64}$'),
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  workspace_id uuid not null,
  user_id uuid not null,
  session_id uuid not null,
  request_key text not null check (request_key ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'),
  product_name text not null check (pg_catalog.char_length(product_name) between 1 and 100),
  benefit text not null check (pg_catalog.char_length(benefit) between 1 and 240),
  channel text not null check (channel in ('TikTok','Instagram Reels','Kwai','YouTube Shorts','Instagram Feed','WhatsApp')),
  action_key text not null references luminar_media_internal.release_gates(action_key),
  price_version integer not null,
  price_credits bigint not null check (price_credits > 0),
  reservation_id uuid not null unique references public.workspace_hub_credit_reservations(id) on delete restrict,
  status text not null default 'reserved' check (status in ('reserved','dispatching','reconciliation_required','capture_pending','release_pending','succeeded','failed','cancelled')),
  revision integer not null default 1 check (revision between 1 and 5),
  claim_token uuid unique,
  claim_expires_at timestamptz,
  release_outcome text check (release_outcome is null or release_outcome in ('failed','cancelled')),
  check ((status='reserved' and revision=1 and claim_token is null and claim_expires_at is null and release_outcome is null)
    or (status='dispatching' and revision=2 and claim_token is not null and claim_expires_at is not null and release_outcome is null)
    or (status='reconciliation_required' and revision=3 and claim_token is not null and claim_expires_at is not null and release_outcome is null)
    or (status='capture_pending' and revision in (3,4) and claim_token is not null and claim_expires_at is not null and release_outcome is null)
    or (status='succeeded' and revision in (4,5) and claim_token is not null and claim_expires_at is not null and release_outcome is null)
    or (status='release_pending' and revision=2 and claim_token is null and claim_expires_at is null and release_outcome is not null and release_outcome='cancelled')
    or (status='release_pending' and revision in (3,4) and claim_token is not null and claim_expires_at is not null and release_outcome is not null)
    or (status='cancelled' and revision=3 and claim_token is null and claim_expires_at is null and release_outcome is not null and release_outcome='cancelled')
    or (status in ('failed','cancelled') and revision in (4,5) and claim_token is not null and claim_expires_at is not null and release_outcome is not null and release_outcome=status)),
  created_at timestamptz not null default pg_catalog.now(),
  unique (workspace_id,user_id,request_key),
  foreign key (workspace_id,user_id) references public.workspace_members(workspace_id,user_id) on delete restrict
);
create index media_jobs_ready_idx on luminar_media_internal.jobs(created_at,job_key) where status='reserved';
alter table luminar_media_internal.release_gates enable row level security;
alter table luminar_media_internal.jobs enable row level security;
revoke all on all tables in schema luminar_media_internal from public, anon, authenticated, service_role;

-- The only paid actions are media. Disallow creating a bare reservation in
-- this proposal. Existing migrations and hosted grants are untouched.
revoke execute on function public.reserve_hub_action_credits(uuid,text,text,text) from authenticated;

create function luminar_media_internal.create_job(
  p_workspace uuid, p_actor uuid, p_session uuid, p_request text,
  p_product text, p_benefit text, p_channel text, p_format text, p_variant text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_key text;
  v_fingerprint text;
  v_action text;
  v_existing luminar_media_internal.jobs%rowtype;
  v_price public.workspace_hub_action_prices%rowtype;
  v_rate public.workspace_hub_action_rate_policies%rowtype;
  v_window timestamptz;
  v_reservation uuid;
  v_legal_count integer;
  v_accepted_count integer;
begin
  -- Only the trusted coordinator can pass actor/session from verified Auth.
  -- Never forward identity parameters supplied by a browser.
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception using errcode='42501',message='Trusted media coordinator required';
  end if;
  if p_workspace is null or p_actor is null or p_session is null
     or p_request is null or p_request !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'
     or p_product is null or pg_catalog.char_length(p_product) not between 1 and 100 or p_product <> pg_catalog.btrim(p_product) or p_product ~ '^\s*$'
     or p_benefit is null or pg_catalog.char_length(p_benefit) not between 1 and 240 or p_benefit <> pg_catalog.btrim(p_benefit) or p_benefit ~ '^\s*$'
     or p_channel is null or p_channel not in ('TikTok','Instagram Reels','Kwai','YouTube Shorts','Instagram Feed','WhatsApp')
     or p_format is null or p_format not in ('image','video')
     or (p_format='image' and p_variant is not null)
     or (p_format='video' and (p_variant is null or p_variant not in ('grok_lite','minimax'))) then
    raise exception using errcode='22023',message='Invalid media request';
  end if;
  v_action := case when p_format='image' then 'affiliate.shopee.image.generate'
    else 'affiliate.shopee.video.' || p_variant || '.generate' end;
  -- Matches Node JSON.stringify of the normalized tuple (strings/null only).
  v_key := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.array_to_json(array['luminar-media-v1',p_workspace::text,p_actor::text,'affiliate','shopee',p_request])::text,'UTF8')),'hex');
  v_fingerprint := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.array_to_json(array['luminar-media-input-v1',v_key,p_product,p_benefit,p_channel,p_format,p_variant])::text,'UTF8')),'hex');

  perform 1 from auth.users u where u.id=p_actor and u.email_confirmed_at is not null and u.is_anonymous=false for share;
  if not found then raise exception using errcode='42501',message='Media access denied'; end if;
  perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_actor and (s.not_after is null or s.not_after>pg_catalog.now()) for share;
  if not found then raise exception using errcode='42501',message='Media access denied'; end if;
  -- Lock membership and entitlement; serializes overlapping requests in
  -- the same workspace before replay/price/credit checks.
  perform 1 from public.workspace_members m where m.workspace_id=p_workspace and m.user_id=p_actor
    and m.status='active' and m.role in ('owner','admin','member') for update;
  if not found then raise exception using errcode='42501',message='Media access denied'; end if;
  perform 1 from public.workspace_hub_entitlements e where e.workspace_id=p_workspace and e.hub_key='affiliate'
    and e.status='active' and e.plan_code is not null
    and (e.starts_at is null or e.starts_at<=pg_catalog.now()) and (e.ends_at is null or e.ends_at>pg_catalog.now()) for update;
  if not found then raise exception using errcode='42501',message='Media access denied'; end if;
  perform 1 from public.legal_document_versions d where d.status='published' and d.is_current
    and d.document_type in ('terms_of_use','privacy_notice') order by d.document_type for share;
  perform 1 from public.user_legal_acceptances a join public.legal_document_versions d on d.id=a.document_version_id
    where a.user_id=p_actor and d.status='published' and d.is_current order by d.document_type for share of a;
  select pg_catalog.count(*) into v_legal_count from public.legal_document_versions d
    where d.status='published' and d.is_current and d.document_type in ('terms_of_use','privacy_notice');
  select pg_catalog.count(distinct d.document_type) into v_accepted_count from public.legal_document_versions d
    join public.user_legal_acceptances a on a.document_version_id=d.id and a.user_id=p_actor
    where d.status='published' and d.is_current and ((d.document_type='terms_of_use' and a.action_type='accepted_terms')
    or (d.document_type='privacy_notice' and a.action_type='acknowledged_privacy'));
  if v_legal_count<>2 or v_accepted_count<>2 then raise exception using errcode='42501',message='Media access denied'; end if;

  select * into v_existing from luminar_media_internal.jobs j where j.workspace_id=p_workspace and j.user_id=p_actor and j.request_key=p_request for update;
  if found then
    if v_existing.job_key<>v_key or v_existing.fingerprint<>v_fingerprint then
      raise exception using errcode='22023',message='Media request conflicts with existing job';
    end if;
    return v_existing.job_key;
  end if;

  perform 1 from luminar_media_internal.release_gates g where g.action_key=v_action and g.enabled for share;
  if not found then raise exception using errcode='42501',message='Media generation is disabled'; end if;
  select * into v_price from public.workspace_hub_action_prices p where p.hub_key='affiliate' and p.action_key=v_action
    and p.is_active and (p.starts_at is null or p.starts_at<=pg_catalog.now()) and (p.ends_at is null or p.ends_at>pg_catalog.now()) for share;
  if not found then raise exception using errcode='42501',message='Media price is not active'; end if;
  select * into v_rate from public.workspace_hub_action_rate_policies p where p.hub_key='affiliate' and p.action_key=v_action
    and p.is_active and (p.starts_at is null or p.starts_at<=pg_catalog.now()) and (p.ends_at is null or p.ends_at>pg_catalog.now()) for share;
  if not found then raise exception using errcode='42501',message='Media rate policy is not active'; end if;

  -- Reuse the existing wallet, ledger and rate bucket; no external request.
  -- Any exception rolls back every new write, including the rate slot.
  v_window := pg_catalog.to_timestamp((pg_catalog.floor(extract(epoch from pg_catalog.now())/v_rate.window_seconds)*v_rate.window_seconds)::double precision);
  insert into public.workspace_hub_action_rate_buckets(workspace_id,hub_key,action_key,user_id,window_start,request_count)
  values(p_workspace,'affiliate',v_action,p_actor,v_window,1)
  on conflict(workspace_id,hub_key,action_key,user_id,window_start) do update
    set request_count=public.workspace_hub_action_rate_buckets.request_count+1,updated_at=pg_catalog.now()
    where public.workspace_hub_action_rate_buckets.request_count<v_rate.max_requests;
  if not found then raise exception using errcode='42501',message='Media rate limit exceeded'; end if;

  update public.workspace_hub_credit_accounts set reserved_credits=reserved_credits+v_price.credits_per_use
    where workspace_id=p_workspace and hub_key='affiliate' and balance_credits-reserved_credits>=v_price.credits_per_use;
  if not found then raise exception using errcode='P0001',message='Insufficient hub credits'; end if;
  -- A legacy bare reservation with this key must never be adopted. A
  -- unique violation aborts the entire transaction rather than reusing it.
  insert into public.workspace_hub_credit_reservations(workspace_id,hub_key,amount_credits,idempotency_key,created_by)
    values(p_workspace,'affiliate',v_price.credits_per_use,'media:'||v_key,p_actor) returning id into v_reservation;
  insert into public.workspace_hub_credit_ledger(workspace_id,hub_key,entry_type,amount_credits,reservation_id,idempotency_key)
    values(p_workspace,'affiliate','reserve',v_price.credits_per_use,v_reservation,'reserve:'||v_reservation::text);
  insert into luminar_media_internal.jobs(job_key,fingerprint,workspace_id,user_id,session_id,request_key,product_name,benefit,channel,action_key,price_version,price_credits,reservation_id)
    values(v_key,v_fingerprint,p_workspace,p_actor,p_session,p_request,p_product,p_benefit,p_channel,v_action,v_price.version,v_price.credits_per_use,v_reservation);
  return v_key;
end;
$$;
revoke all on function luminar_media_internal.create_job(uuid,uuid,uuid,text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function luminar_media_internal.create_job(uuid,uuid,uuid,text,text,text,text,text,text) to service_role;
create function public.create_shopee_affiliate_media_job(uuid,uuid,uuid,text,text,text,text,text,text)
returns text language sql security invoker set search_path='' as $$
  select luminar_media_internal.create_job($1,$2,$3,$4,$5,$6,$7,$8,$9);
$$;
revoke all on function public.create_shopee_affiliate_media_job(uuid,uuid,uuid,text,text,text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.create_shopee_affiliate_media_job(uuid,uuid,uuid,text,text,text,text,text,text) to service_role;
