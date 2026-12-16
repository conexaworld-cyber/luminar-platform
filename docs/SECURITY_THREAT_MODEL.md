# Initial Threat Model — Identity and Tenant Data

Status: design baseline; requires review before authentication or database implementation.

## Assets to protect
- User credentials, email addresses and active sessions.
- Workspace-owned business information and uploaded content.
- Seller and Affiliate subscription state, entitlements and usage/credit records.
- Marketplace OAuth access and refresh tokens, API credentials and external account identifiers.
- Billing-provider identifiers and verified webhook events.
- Audit records and administrative actions.

## Trust boundaries
1. Browser to Luminar server: all input is untrusted; the browser cannot assert identity, workspace, role, entitlement, balance or marketplace capability.
2. Luminar server to Supabase: server session and database authorization must be verified; service credentials are privileged and server-only.
3. Workspace to workspace: every tenant-owned record must be isolated by membership and RLS.
4. Seller to Affiliate: a shared login does not grant cross-hub entitlements or access to hub-specific data.
5. Luminar to marketplace: OAuth scopes and API capabilities are external grants, not inferred from a connected status label.
6. Billing provider to Luminar: webhook payloads are untrusted until signature verification, event deduplication and state-transition validation.
7. Background workers and n8n: jobs are untrusted messages; validate tenant, actor, requested capability and idempotency on execution.

## Threat scenarios and required controls

| Threat | Example | Required controls |
|---|---|---|
| Broken object-level authorization | User changes workspace_id in a request | Server-side membership resolution; RLS predicates; negative cross-tenant tests |
| Cross-hub privilege escalation | Seller subscription used to unlock Affiliate | Independent hub entitlement checks on every protected operation |
| Client-side role spoofing | Browser sends role=owner or plan=max | Ignore client role/plan claims; resolve from trusted database state |
| Token exposure | Marketplace refresh token appears in client response or logs | Server-only encrypted storage; response redaction; log scrubbing; key rotation |
| Session misuse | Stale/revoked session continues sensitive action | Verified server session; short-lived sensitive authorization; session revocation strategy |
| Webhook replay | Duplicate payment event credits a wallet twice | Signature verification; provider event ID uniqueness; idempotent transaction |
| Credit race | Concurrent requests spend same balance | Atomic ledger transaction; idempotency key; concurrency-safe balance calculation |
| Queue tenant confusion | Job processes a different workspace's resource | Signed/validated job context; re-check membership/entitlement at execution; scoped DB access |
| Enumeration | Recovery endpoint reveals registered emails | Uniform response and timing-conscious handling; rate limits |
| Abuse and brute force | Repeated login or verification requests | Provider-supported rate limits, abuse monitoring and generic errors |
| Supply-chain compromise | Compromised dependency reads server secrets | Lockfile, pinned versions, minimal dependencies, secret scope and CI checks |
| Sensitive telemetry leakage | Sentry/PostHog captures tokens or personal data | Scrub headers, query params and payload fields; minimize collection; retention policy |

## Security invariants
- No tenant data is returned until membership is verified.
- No hub operation is allowed without the corresponding active entitlement or explicitly documented grace state.
- No marketplace operation is allowed without a connection and exact granted capability.
- No token, secret, password, recovery token or full payment instrument is written to application logs.
- No client-side value is authoritative for role, workspace, entitlement, price, balance or usage.
- All money/credit/entitlement transitions are auditable and idempotent.
- Privileged server credentials are never bundled into browser code.

## Required verification before release
- Cross-workspace SELECT/INSERT/UPDATE/DELETE negative tests for every tenant-owned table.
- Cross-hub access tests for Seller-only, Affiliate-only, both and neither.
- Update ownership reassignment tests (USING + WITH CHECK).
- Session expiry, sign-out and recovery-link replay tests.
- Webhook invalid signature, duplicate event and out-of-order event tests.
- Concurrent usage/credit deduction tests.
- Secret and PII redaction checks in logs and telemetry.
- Dependency and static security checks in CI.

## Deferred decisions
- Exact session lifetime and MFA policy.
- Secret vault/encryption mechanism and rotation schedule.
- Billing provider and webhook contract.
- Data retention, deletion and export policy.
- Incident response and support impersonation controls.
