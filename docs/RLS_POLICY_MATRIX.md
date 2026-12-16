# Tenant Row-Level Security Policy Matrix

Status: policy design only. No SQL policies or grants have been created or applied.

## Two independent controls

PostgreSQL grants decide whether a role can reach a table/function. RLS decides which rows that role can access. Both must be intentionally configured for every object exposed through the Data API. A policy does not remove an overly broad GRANT.

- Exposed tenant tables: enable RLS and grant only required operations.
- Signed-out users: no tenant access; revoke anon grants unless a route is explicitly public.
- private schema: do not expose through Data API and do not grant to anon/authenticated.
- Never treat TO authenticated alone as authorization.

## Canonical predicates

For tenant-owned data, access requires an active membership in the row's workspace. Hub-specific operations additionally require the matching effective entitlement.

Preferred membership check:

- A narrowly scoped helper in private, such as private.is_workspace_member(workspace_id), may be used if needed to avoid recursive RLS checks.
- Default to SECURITY INVOKER.
- If a SECURITY DEFINER helper is unavoidable, it is a documented exception: keep it outside exposed schemas, use an empty/fixed search_path, qualify every object, check auth.uid() explicitly, revoke EXECUTE from PUBLIC, grant only to the needed role and review with advisors.
- Do not place role or entitlement decisions in user-editable JWT metadata.

## Per-table policy matrix

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | Own user row | Own row through onboarding/profile flow | Own editable profile fields only; never protected fields | No direct client delete |
| workspaces | Active members | Personal workspace creation through idempotent onboarding transaction only | Owner/admin through server-validated flow; protect workspace type and owner | No direct client delete |
| workspace_members | Own membership row initially | Provisioning function only; team invitations later | No direct client role/owner changes | No direct client deletion during initial release |
| hub_subscriptions | Workspace owner/admin under billing visibility policy | Backend/billing only | Backend/billing only | Backend lifecycle only |
| hub_entitlements | Workspace members; expose only safe plan/access fields | Backend only | Backend only | Backend only |
| marketplace_connections | Workspace members or designated integration managers; only safe metadata | Validated OAuth callback/backend only | Backend only for status and connection metadata | Server disconnect workflow only |
| marketplace_connection_grants | Workspace owners/admins or integration managers | Backend only | Backend only | Backend only |
| private.integration_credentials | No Data API access; backend worker only | Backend worker only | Backend worker only | Backend revocation/retention process |
| hub_credit_wallets | Owner/admin or explicitly authorized usage view | Backend only | Backend transaction only | Never direct delete |
| usage_ledger | Workspace members with permitted hub/usage visibility | Backend only | Never update | Never delete ledger entries |
| audit_events | Owner/admin with audit permission; minimize fields | Backend only | Never update | Retention process only |

## Required policies and constraints

- INSERT: use WITH CHECK to bind rows to auth.uid() or an authorized workspace; the personal workspace bootstrap may create only a personal workspace owned by auth.uid().
- UPDATE: require both USING and WITH CHECK; UPDATE also requires a corresponding SELECT policy.
- DELETE: avoid direct client delete for financial, audit, membership and connection records.
- Hub resources: membership alone is insufficient; every protected action checks its own hub entitlement server-side.
- Marketplace resources: connection active + exact connection grant + valid workspace membership are required.
- Views: use security_invoker where supported or keep them in an unexposed schema with grants revoked.
- Functions: explicitly control EXECUTE; newly created functions may have EXECUTE granted to PUBLIC by PostgreSQL defaults.
- No broad service_role use in application request paths. Secret/service role access is reserved for trusted workers and administrative tasks.

## Negative test matrix

For every tenant-owned table:
- User A can read permitted rows in Workspace A.
- User A cannot read rows in Workspace B.
- User A cannot insert into Workspace B.
- User A cannot update workspace_id, owner or related ownership to Workspace B.
- User A cannot delete rows outside Workspace A.
- Authenticated user without membership has no access.
- Anonymous user has no tenant access.
- Seller-only cannot access Affiliate resources and vice versa.
- Hub preference both grants neither entitlement.
- Marketplace connection without a grant cannot execute that capability.
- Browser roles cannot read credentials or execute privileged functions.
- No user can create a second personal workspace or promote themselves to admin/owner.

## Test tooling

Use pgTAP tests per table for grants and policy behavior, plus application-level integration/E2E tests for entitlement and marketplace capability checks. A successful empty result is not enough for a negative test: assert the expected row count or a permission error and verify no mutation occurred.

## Implementation gate

Do not write or apply hosted policies until the ERD, exact columns, helper-function privileges, indexes and negative tests have been reviewed together. See docs/DATA_MODEL.md and docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md.
