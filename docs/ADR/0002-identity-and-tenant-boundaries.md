# ADR 0002: Identity and Tenant Boundaries

- Status: Proposed
- Date: 2026-12-16
- Decision owners: Luminar product and engineering

## Context
Luminar offers two independent hubs, Seller and Affiliate, under one customer account. A customer may subscribe to either or both. Business data and marketplace authorizations must remain isolated between workspaces and must not leak across hubs or tenants.

## Decision
Adopt a single authenticated user identity with workspace-based tenancy. A personal workspace is provisioned during onboarding. Workspace membership is the authorization root for tenant data. Seller and Affiliate access are separate entitlements attached to a workspace and hub. Marketplace connections are scoped to workspace, marketplace and hub capability. Usage/credit accounting is isolated per workspace and hub.

Start with a modular Next.js application and a relational PostgreSQL model. Do not introduce microservices or a complex organization-management interface at this stage.

## Consequences
Positive:
- One login supports both products.
- Subscription and usage boundaries remain independent.
- Team workspaces can be introduced without changing ownership semantics.
- RLS can enforce tenant isolation consistently.

Trade-offs:
- Every tenant-owned query and mutation must carry a workspace context.
- RLS policies and backend entitlement checks require careful testing.
- Billing and usage operations need transactional, idempotent server-side logic.

## Security constraints
- Auth user UUID is the identity key.
- User-editable metadata is not authorization data.
- RLS must combine authenticated role with workspace membership predicates.
- UPDATE policies require both USING and WITH CHECK.
- Service-role credentials and marketplace tokens remain server-side.
- No cross-hub access is implied by account identity or marketplace connection.

## Alternatives considered
1. One account table with is_seller / is_affiliate booleans: rejected because it couples access to profile flags and does not model subscriptions, limits or lifecycle independently.
2. Separate user accounts for each hub: rejected because it creates duplicate identities and a fragmented customer experience.
3. Global account data without workspaces: rejected because it makes future team access and tenant isolation harder.

## Follow-up
Before database implementation, review the threat model, ERD, RLS matrix, token-vault approach and negative isolation tests. No database changes are authorized by this ADR.
