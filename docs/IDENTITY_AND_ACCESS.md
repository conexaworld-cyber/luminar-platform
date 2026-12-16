# Identity, Workspaces and Access Model

Status: proposed architecture — not implemented against a database.

## Goals
- One Luminar identity per person.
- Seller and Affiliate are independent product areas that can be used separately or together.
- Each hub has independent entitlement, subscription, usage allowance and, when applicable, credit balance.
- Workspace boundaries support individual use now and team access later.
- Marketplace authorization is scoped to a workspace, marketplace and hub capability.
- Authorization is enforced server-side and by PostgreSQL RLS; hiding UI is never access control.

## Core concepts

### User identity
Supabase Auth owns credentials, email verification, sessions and recovery. The application references the immutable Auth user UUID as the identity key. Profile data is application data, not an authorization source.

Never authorize from user-editable profile metadata or client-supplied role/hub values.

### Workspace
A workspace is the tenant boundary for business data. Initially, onboarding can create one personal workspace automatically for each new user. The schema should support multiple workspaces and team membership later without requiring a redesign.

Suggested fields: id (UUID), name, slug (unique where applicable), created_at, updated_at.

### Membership
workspace_members links user_id to workspace_id, with a constrained role such as owner, admin, analyst or member. Membership is the basis for workspace access. A user may belong to multiple workspaces.

The initial product may expose only owner-level personal workspaces; do not build a complex team-management UI until it is needed.

### Hub entitlement and subscription
Represent Seller and Affiliate as distinct product identifiers, not as a single account-wide plan flag.

A subscription belongs to a workspace and a hub. Enforce one current entitlement per workspace/hub through transactional business rules and suitable database constraints. Subscription lifecycle state must distinguish trialing, active, past_due, canceled, expired and incomplete where relevant.

A user may subscribe to Seller, Affiliate or both. Access to one hub must not imply access to the other.

### Usage and credits
If a hub uses metered actions or credits, keep its wallet/allowance and immutable ledger scoped to workspace + hub. Do not share balances across Seller and Affiliate by default. Ledger writes and balance changes must be transactional and idempotent. Never trust a balance supplied by the browser.

### Marketplace connections
A connection is owned by a workspace and explicitly records marketplace, hub, connection status, granted capabilities, external account reference and authorization timestamps.

Do not assume a marketplace connection grants every capability or grants access to both hubs. Keep the authorization scope narrow and auditable.

OAuth tokens, refresh tokens and API secrets must never be returned to the browser or stored in ordinary readable application columns. Use a server-only secret-management/encryption design with rotation and least-privilege access. Do not connect the legacy Supabase project.

## Authorization rules
1. Resolve the authenticated user from the verified server-side session.
2. Resolve workspace membership on the server for every protected operation.
3. Check the required hub entitlement independently for every hub operation.
4. Check marketplace connection status and the exact capability before calling a connector.
5. Enforce tenant isolation in RLS on every exposed tenant table.
6. Use explicit TO authenticated policies plus ownership/membership predicates; authentication alone is not authorization.
7. For UPDATE policies, use both USING and WITH CHECK to prevent reassignment across tenants.
8. Keep service credentials and privileged operations server-side. Never expose service-role or secret keys through NEXT_PUBLIC_ variables.
9. Treat webhook events and billing-provider callbacks as untrusted until signature and idempotency validation succeeds.
10. Record security-sensitive changes in an audit trail without logging tokens or other secrets.

## Initial logical entities
- profiles — user-facing profile fields keyed to Auth user.
- workspaces — tenant boundary.
- workspace_members — user/workspace relationship and role.
- hub_subscriptions — workspace + hub subscription state and provider references.
- hub_entitlements — effective access and plan limits derived by trusted backend logic.
- marketplace_connections — workspace + marketplace + hub authorization metadata.
- usage_ledger — append-only usage/credit events scoped to workspace + hub.
- audit_events — security and administrative event metadata.

These are logical entities, not a committed SQL schema. Exact columns, indexes, constraints, RLS policies, retention and billing-provider mapping require a reviewed migration design.

## Out of scope for this phase
- Creating or modifying a Supabase project.
- Applying SQL or migrations.
- Enabling OAuth providers or marketplace API credentials.
- Implementing payment processing, team invitations or role-management screens.
- Reusing the legacy project's database, Auth users, secrets or storage.

## Acceptance criteria before implementation
- Threat model and data classification reviewed.
- ERD and migration plan reviewed.
- RLS policies specified per table and operation, including cross-workspace negative tests.
- Hub entitlement checks tested for Seller-only, Affiliate-only, both and neither.
- Credit/usage ledger idempotency and concurrency strategy documented.
- Token storage, rotation, revocation and audit approach approved.
- Auth UX states designed for desktop and mobile.
