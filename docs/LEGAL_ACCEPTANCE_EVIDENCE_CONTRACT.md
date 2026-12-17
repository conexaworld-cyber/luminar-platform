# Legal acceptance evidence archive

**Status:** Archive schema, server-only worker and database deletion guards implemented in the branch; migration not applied to the live Supabase project. This is an engineering control, not a legal opinion or an approved retention policy.

## Evidence archive

Migration: `supabase/migrations/20261217013000_create_legal_acceptance_evidence_archive.sql`.

The archive stores, per source acceptance:

- Source acceptance UUID as an opaque idempotency/reference key, without an FK to Auth or the source ledger.
- HMAC-SHA-256 subject fingerprint and explicit key-version label. The raw subject UUID and email are not stored.
- Acceptance action, locale and occurrence timestamp.
- Exact legal document version ID, type, version, full text snapshot and SHA-256.
- The exact approved retention-policy revision, reviewer audit identity/role, trigger, period, disposition, legal-basis/approval references and approval-document SHA-256.
- Database archive timestamp and SHA-256 of the canonical JSONB record payload.

The archive has RLS enabled, no client-role grants, service-role SELECT/INSERT only, an append-only guard for UPDATE/DELETE/TRUNCATE and a unique source-acceptance key. Its FK to the legal review revision uses `ON DELETE RESTRICT`; it has no Auth-user FK.

## Archive and verification operations

- `archive_legal_acceptance_evidence` is an idempotent, service-role-only SECURITY INVOKER RPC.
- It loads the source acceptance and exact document version from the database, verifies the document SHA-256, and requires the latest review for `legal_acceptance_evidence` to be approved with `archive` disposition.
- A BEFORE INSERT trigger independently rechecks the source row, document snapshot, current review snapshot and hashes before persisting.
- `verify_legal_acceptance_evidence_archive` recomputes the document and record SHA-256 values and verifies the original historical approval revision. It does not require that the old revision is still the latest decision.
- `src/lib/legal/archive-acceptance-evidence.ts` is a server-only batch worker. It verifies existing records, archives missing rows, verifies each new row and uses bounded pagination. It returns aggregate counts only.

The independent server-only key is `LEGAL_EVIDENCE_SUBJECT_HMAC_SECRET` (minimum 32 bytes) plus `LEGAL_EVIDENCE_SUBJECT_HMAC_KEY_VERSION`. It must not reuse `LEGAL_CONSENT_SIGNING_SECRET`. No value has been provisioned. A fingerprint is pseudonymous personal data, not anonymization.

## Database deletion barrier

The migration installs two fail-closed guards:

1. `BEFORE DELETE` on `public.user_legal_acceptances`, blocking direct source-ledger deletion.
2. `BEFORE DELETE OR UPDATE OF deleted_at` on `auth.users`, blocking physical deletion and Auth soft deletion.

The Auth trigger intentionally denies deletion even when an acceptance archive exists. It remains in place until every retention category has an approved and operationally verified disposition and a future release migration explicitly replaces the guard. This includes all ten registered categories, not only legal acceptance evidence.

Supabase documents that trigger failures on `auth.users` can surface as Auth user-management errors. This is an intentional fail-closed outcome for account deletion/soft deletion; it is not enabled in the live project yet. Sign-up and ordinary user updates do not match the trigger event. See the current [Supabase user-management guide](https://supabase.com/docs/guides/auth/managing-user-data) and [Auth trigger troubleshooting](https://supabase.com/kb/troubleshooting/dashboard-errors-when-managing-users-N1ls4A).

## Explicit non-behavior

- Does not delete or modify source acceptance rows.
- Does not delete or soft-delete Auth accounts.
- Does not calculate an expiry date or infer a retention start event.
- Does not schedule jobs or activate any retention disposition.
- Does not approve a policy. The current live registry remains pending legal review.
- Does not archive anything in the live database until the migration is separately approved and applied and the HMAC secret is provisioned.

## Validation and activation gates

- pgTAP: 26 assertions run in a transaction containing the two branch migrations; the transaction is rolled back.
- The tests include idempotency, exact document snapshots, HMAC shape, record/document digest verification, historical approval verification after supersession, append-only permissions, direct ledger deletion blocking, and physical/soft Auth deletion blocking.
- Live Supabase verification must continue to show that the archive table and triggers are absent until the migration is approved for deployment.
- Before any real deletion is enabled: legal approval for all ten categories, security review of key storage/rotation, proof all acceptance rows are archived and verified, implementation and testing of every other category disposition, and a separate release migration replacing the hard deletion guard.

No deploy, live migration, account deletion or legal approval is part of this branch work.
