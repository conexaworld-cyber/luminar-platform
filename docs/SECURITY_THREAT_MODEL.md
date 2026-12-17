# Threat Model — Identity and Tenant Data

Status: design baseline updated on 2026-12-16; release controls must be implemented and tested before live customer data is stored.

## Assets to protect

- User credentials, email addresses, sessions, recovery and verification links.
- Workspace-owned business information, reports and uploaded content.
- Seller/Affiliate subscriptions, entitlements, quotas, wallets and immutable usage ledger.
- Marketplace OAuth access/refresh tokens, client credentials and external account references.
- Billing-provider customer/subscription references and webhook event integrity.
- Audit records, administrative operations and encryption key metadata.

## Trust boundaries

1. Browser → Luminar server: all fields, IDs, workspace, role, hub, plan and balance values are untrusted.
2. Luminar server → Supabase Auth/Database: request-scoped session must be validated; publishable key is not authorization; service/secret credentials are privileged.
3. Workspace → workspace: every tenant-owned record must be isolated by membership and RLS.
4. Seller → Affiliate: one login does not imply cross-hub entitlement or data access.
5. Luminar → marketplace: connection status and marketplace grants must be checked independently for each capability.
6. Billing provider → Luminar: webhook data is untrusted until signature verification, deduplication and valid state transition.
7. Browser callback → OAuth completion: callback parameters are untrusted; validate state, PKCE, user, workspace, marketplace and redirect allowlist.
8. Worker/Queues/n8n → backend: queued payloads are untrusted messages; re-check tenant, actor, entitlement, connection and idempotency when executing.

## Threat scenarios and required controls

| Threat | Example | Required controls |
|---|---|---|
| Broken object-level authorization | User changes workspace_id in a request | Resolve membership server-side; RLS predicates; cross-tenant negative tests |
| Cross-hub privilege escalation | Seller plan used to unlock Affiliate | Separate subscription and entitlement per workspace/hub; server enforcement |
| Client-side role spoofing | Browser sends role=owner or plan=max | Ignore client role/plan claims; resolve from trusted database state |
| Profile metadata abuse | User edits user_metadata to claim a role | Never use user-editable metadata for authorization |
| Session spoofing or replay | Client supplies stale or forged cookie/JWT | SSR cookies with PKCE; validate signed claims; use getUser where current Auth user state is required; revoke sessions and test replay |
| Email enumeration | Recovery endpoint reveals registered emails | Uniform response, rate limits and generic errors |
| Token exposure | Refresh token appears in API response, database export or log | App-layer envelope encryption; private schema; server-only KMS access; response/log scrubbing |
| OAuth callback forgery | Attacker changes workspace, hub or redirect in callback | One-time random state, PKCE, short TTL, server-side transaction and redirect allowlist |
| Credential substitution | Ciphertext from one connection copied to another | AES-GCM authenticated additional data binds ciphertext to connection, marketplace and key version |
| Key compromise | Runtime key or KMS credentials leaked | KMS access policy, worker-only decrypt, key versioning, rotation and incident revocation |
| Webhook replay | Duplicate event grants credits twice | Verify provider signature, unique event ID, idempotent transaction and valid state machine |
| Credit race | Concurrent requests overspend wallet | Atomic ledger transaction, row lock, idempotency key and nonnegative balance constraint |
| Queue tenant confusion | Job processes another workspace's resource | Validate job context and re-check membership/entitlement/capability on execution |
| Data API overexposure | Table has GRANT but no proper policy | Separate GRANT and RLS review; explicit schema exposure; no anon access by default |
| Privileged function abuse | SECURITY DEFINER callable by unintended roles | Prefer invoker; narrow definer exception, private schema, fixed search_path, auth.uid check and explicit EXECUTE grants |
| Sensitive telemetry leakage | Sentry/PostHog captures tokens or personal data | Scrub headers, query parameters and payload fields; minimize collection and retention |
| Supply-chain compromise | Dependency reads server secrets | Lockfile, pinned packages, minimal dependencies and secret scope |

## Security invariants

- No tenant data is returned until workspace membership is validated.
- No hub operation is allowed without its own effective entitlement or documented grace state.
- No marketplace operation is allowed without an active connection and exact capability grant.
- No token, secret, password, recovery token or full payment instrument is written to application logs or telemetry.
- No browser-supplied value is authoritative for user, workspace, role, entitlement, price, balance or usage.
- Money, entitlement and credit transitions are auditable, transactional and idempotent.
- Secret keys and privileged database credentials are never bundled into browser code.
- private schema is not exposed through the Data API.
- Every exposed table has both explicit grants and RLS policies.

## Required verification before release

- Cross-workspace SELECT/INSERT/UPDATE/DELETE negative tests for every tenant-owned table.
- Cross-hub tests: Seller only, Affiliate only, both and neither; verify hub preference does not grant an entitlement.
- Ownership reassignment tests for workspace_id, user_id and role using USING + WITH CHECK.
- Session expiry, sign-out, verification-link expiry, recovery-link replay and email-enumeration tests.
- OAuth state reuse, redirect tampering, wrong-workspace callback and token-refresh concurrency tests.
- Webhook invalid signature, duplicate event and out-of-order event tests.
- Concurrent wallet deduction and idempotent retry tests.
- Secret/PII redaction in logs, Sentry, PostHog and worker traces.
- Grants/RLS pgTAP tests and Supabase security advisors.
- Dependency and static security checks in CI.

## Deferred decisions

- Exact session lifetime, MFA rollout and password policy.
- KMS/secret-manager vendor and key rotation schedule.
- Billing provider and webhook contracts.
- Data retention, account deletion/export and jurisdictional obligations.
- Incident response, key compromise playbook and support access model.

## Related architecture

- docs/DATA_MODEL.md
- docs/RLS_POLICY_MATRIX.md
- docs/ADR-0003-MARKETPLACE-CREDENTIALS.md
- docs/ADR-0004-PERSONAL-WORKSPACE-PROVISIONING.md
- docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md


## Registros de aceite e ciência legal

- O navegador não é autoridade para user_id, versão documental, timestamp nem evento final de aceite.
- Cadastro coleta duas ações separadas: aceite dos Termos e ciência da Política de Privacidade.
- O servidor valida documentos current/published e SHA-256 do texto exato.
- Um HMAC temporário vincula e-mail normalizado e IDs/tipos/versões/hashes. O callback exige PKCE e e-mail confirmado.
- O registro final é gravado por módulo server-only com SUPABASE_SECRET_KEY, nunca por RPC aberta ao usuário.
- O ledger é append-only para papéis de aplicação. authenticated tem apenas SELECT próprio; service_role tem SELECT/INSERT.
- Ciência da Política não é consentimento genérico para todos os tratamentos opcionais.
- Não armazenamos IP, fingerprint ou dados de dispositivo para este evento. Retenção/anonymização precisa de revisão jurídica.
- Comprovante expirado, e-mail diferente, documento alterado ou falha de gravação não deve provisionar workspace.
