# Tenant Row-Level Security Policy Matrix

Status: policy design only. No SQL policies have been created or applied.

## Common policy predicate

For tenant-owned rows, access is based on a verified authenticated user having an active membership in the row's workspace. In policy design, use an explicit TO authenticated clause plus a membership predicate. Authentication alone is insufficient.

Do not use user-editable user metadata for authorization. Prefer normalized membership and entitlement records over role claims embedded in a JWT.

## Table matrix

| Logical table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | Own user row | Own user row, if client-created | Own user row; protected fields server-managed | No direct client delete |
| workspaces | Active members | Server onboarding flow only | Owner/admin, restricted fields | No direct client delete |
| workspace_members | Members may see permitted membership data | Owner/admin invitation flow; server validates | Owner/admin; prevent self-promotion and owner reassignment | Owner/admin; protect last owner |
| hub_subscriptions | Workspace owner/admin; members only if product policy requires | Server/billing service only | Server/billing service only | Server lifecycle only |
| hub_entitlements | Server-resolved; client read only if filtered by workspace membership | Server only | Server only | Server only |
| marketplace_connections | Members with explicit integration-management permission | Server OAuth callback after state validation | Server only for token/status/scope fields | Owner/admin disconnect flow through server |
| usage_ledger | Workspace owner/admin and authorized billing/usage views | Server only | Never update ledger entries | Never delete ledger entries |
| audit_events | Owner/admin with audit permission; minimize fields | Server only | Never update | Retention process only |

## Required details per policy

- INSERT: validate workspace membership and role in WITH CHECK or keep writes server-only.
- UPDATE: require both USING and WITH CHECK; a user must not move a row to another workspace or change its owner.
- DELETE: prefer soft lifecycle transitions for subscriptions and connections; preserve financial/audit records.
- Views: if exposed, use security_invoker where supported and verify underlying RLS behavior. Otherwise keep views in an unexposed schema or revoke public access.
- Functions: default to invoker privileges. Any security-definer function requires a documented exception, narrow grants, explicit auth.uid() checks and security review.
- Exposed tables: enable RLS on every table in exposed schemas. RLS does not itself grant Data API privileges; explicit grants and Data API exposure must be reviewed separately.

## Hub-specific authorization

Workspace membership is necessary but not sufficient for hub-specific resources. Every Seller operation must additionally require Seller entitlement; every Affiliate operation must require Affiliate entitlement. A connected marketplace account does not imply a hub subscription.

The initial design does not require every row to carry a hub_id. Where data is inherently hub-specific, include a constrained hub identifier and enforce it in the access path. Shared profile/workspace records remain hub-neutral.

## Test matrix

For each tenant-owned table, test:
- User A can read permitted rows in Workspace A.
- User A cannot read rows in Workspace B.
- User A cannot insert a row into Workspace B.
- User A cannot update a row into Workspace B (including workspace_id and owner fields).
- User A cannot delete rows outside Workspace A.
- An authenticated user without membership has no access.
- Anonymous users have no tenant access.
- Seller-only entitlement cannot access Affiliate resources, and vice versa.
- Last-owner protections and privileged server-only writes behave as specified.

## Implementation gate

Do not write or apply production policies until the ERD, exact table columns, helper-function security, indexes and negative tests have been reviewed together. This matrix is not executable SQL and must not be copied blindly into a migration.
