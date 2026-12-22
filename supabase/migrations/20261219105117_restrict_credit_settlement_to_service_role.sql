-- Credit settlement is a privileged ledger transition. Browser sessions may
-- reserve credits through server-priced policies, but must never capture or
-- release reservations directly.
revoke all on function public.settle_hub_credit_reservation(uuid, text)
  from public, anon, authenticated, service_role;

create or replace function public.settle_hub_action_credit_reservation(
  p_reservation_id uuid,
  p_workspace_id uuid,
  p_hub_key text,
  p_action text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reservation public.workspace_hub_credit_reservations%rowtype;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Trusted server role is required';
  end if;
  if p_reservation_id is null
     or p_workspace_id is null
     or p_hub_key is null or p_hub_key not in ('seller', 'affiliate')
     or p_action is null or p_action not in ('capture', 'release') then
    raise exception using errcode = '22023', message = 'Invalid reservation settlement input';
  end if;

  select * into v_reservation
  from public.workspace_hub_credit_reservations as r
  where r.id = p_reservation_id
    and r.workspace_id = p_workspace_id
    and r.hub_key = p_hub_key
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Reservation does not match the authorized workspace and hub';
  end if;
  if v_reservation.status = p_action || 'd' then
    return v_reservation.status;
  end if;
  if v_reservation.status <> 'reserved' then
    raise exception using errcode = '22023', message = 'Reservation is already settled';
  end if;

  if p_action = 'capture' then
    update public.workspace_hub_credit_accounts
    set balance_credits = balance_credits - v_reservation.amount_credits,
        reserved_credits = reserved_credits - v_reservation.amount_credits
    where workspace_id = v_reservation.workspace_id
      and hub_key = v_reservation.hub_key
      and balance_credits >= v_reservation.amount_credits
      and reserved_credits >= v_reservation.amount_credits;
  else
    update public.workspace_hub_credit_accounts
    set reserved_credits = reserved_credits - v_reservation.amount_credits
    where workspace_id = v_reservation.workspace_id
      and hub_key = v_reservation.hub_key
      and reserved_credits >= v_reservation.amount_credits;
  end if;

  if not found then
    raise exception using errcode = 'P0001', message = 'Credit account reservation invariant failed';
  end if;

  update public.workspace_hub_credit_reservations
  set status = p_action || 'd', settled_at = pg_catalog.now()
  where id = p_reservation_id
    and workspace_id = p_workspace_id
    and hub_key = p_hub_key;

  insert into public.workspace_hub_credit_ledger (
    workspace_id, hub_key, entry_type, amount_credits, reservation_id, idempotency_key
  ) values (
    v_reservation.workspace_id,
    v_reservation.hub_key,
    p_action,
    case when p_action = 'capture'
      then -v_reservation.amount_credits
      else v_reservation.amount_credits
    end,
    v_reservation.id,
    p_action || ':' || v_reservation.id::text
  );

  return p_action || 'd';
end;
$$;

revoke all on function public.settle_hub_action_credit_reservation(uuid, uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.settle_hub_action_credit_reservation(uuid, uuid, text, text)
  to service_role;

comment on function public.settle_hub_action_credit_reservation(uuid, uuid, text, text) is
  'Captures/releases a credit reservation atomically. Only the trusted server role may settle; workspace and hub must match the reservation.';
