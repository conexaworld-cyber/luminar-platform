-- Ensure inherited/default privileges cannot make the credit ledger mutable.
-- Service role may append and inspect audit events, but never rewrite or erase them.
revoke all on table public.workspace_hub_credit_ledger from service_role;
grant select, insert on table public.workspace_hub_credit_ledger to service_role;
grant usage, select on sequence public.workspace_hub_credit_ledger_id_seq to service_role;
