# ADR-0007 — Legal acceptance evidence archive and account deletion guard

- **Status:** Implemented in branch; not applied to live Supabase.
- **Date:** 17 December 2026.
- **Scope:** Preservation of legal acceptance evidence and fail-closed account deletion.

## Context

The source acceptance ledger has a foreign key to `auth.users` with `ON DELETE CASCADE`. The retention registry still has ten categories pending legal review. The preceding ADRs add a versioned history for legal decisions but do not preserve source acceptance evidence or prevent Auth deletion at the database layer.

Supabase's current documentation describes deletion of Auth users and warns that failing custom triggers on `auth.users` surface as user-management errors. Therefore the deletion guard is explicit, tested and unapplied until a separate deployment decision.

## Decision — archive representation

Add `public.legal_acceptance_evidence_archive` with these properties:

- Append-only, RLS enabled, no `anon`/ `authenticated` grants; `service_role` SELECT/INSERT only.
- No raw subject UUID, email, or cascading FK to `auth.users`.
- HMAC-SHA-256 subject fingerprint with dedicated secret and key version.
- Exact acceptance metadata and legal document snapshot (type, version, full text, SHA-256).
- Exact approved legal policy revision, reviewer metadata, retention trigger/period, archive disposition and legal/approval references.
- A source-acceptance unique key makes the operation idempotent.
- A composite FK to the versioned legal review uses `ON DELETE RESTRICT`.
- A trigger independently validates the source acceptance, exact document, document SHA-256 and current approved policy snapshot, then calculates a canonical JSONB record SHA-256.
- The separate server-only verifier recomputes both document and record hashes and validates the historical approval revision.

The archive uses a source-acceptance UUID only as an opaque source reference/idempotency key. It is not a foreign key, and it does not expose the Auth UUID. The HMAC fingerprint is pseudonymous personal data.

## Decision — worker

`archiveLegalAcceptanceEvidenceForUser` is server-only. It loads the user's accepted legal versions, skips and verifies existing archive records, builds HMAC fingerprints, invokes the idempotent RPC for missing rows and verifies every newly created archive row. It returns aggregate counts only. It does not delete or update source records.

The HMAC secret is separate from the consent-token signing secret. Its configuration is not provisioned by this change.

## Decision — deletion guard

Install a source-ledger `BEFORE DELETE` trigger and an `auth.users` `BEFORE DELETE OR UPDATE OF deleted_at` trigger. These reject direct ledger deletion, physical Auth deletion and soft deletion.

The Auth guard deliberately blocks every account deletion, even after one acceptance is archived. It is not a conditional release gate because nine other retention categories and their operational dispositions remain unresolved. A future migration must replace the guard only after legal and technical readiness is independently established.

The source ledger remains intact after archiving. No expiry time is derived from the policy trigger because the exact legal start event is not operationally specified.

## Validation

- pgTAP 26 assertions pass in a transaction containing the policy-review and evidence-archive migrations; transaction rolled back.
- Tests verify archive RLS/grants, append-only and truncate protections, source/document/policy consistency, exact snapshot hashes, idempotency, post-write integrity verification, historical approval verification after a newer revision supersedes it, direct ledger deletion blocking, and physical/soft Auth deletion blocking.
- CI is required on the final commit.
- The live project remains unchanged: no archive table, no delete guard, no policy approvals, no test records.

## Release gates

Do not apply this migration or provision its secret until the migration has received security review. Do not enable account deletion until all ten retention categories have approved and implemented dispositions, all evidence archives are verified, the key lifecycle is operational, and a separate release migration explicitly changes the hard deletion guard.

No account deletion, retention job, live migration, deployment or PR merge is part of this ADR.
