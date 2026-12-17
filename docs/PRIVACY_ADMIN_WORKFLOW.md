# Privacy Admin Workflow

Status: internal case queue and append-only review log implemented. Authentication remains disabled in the current environment. No deletion action is available.

## Access model

The admin route is `/admin/privacy`. It is rendered dynamically and requires:
- Supabase Auth enabled.
- Confirmed account email.
- A sign-in in the last 15 minutes.
- Server-managed `app_metadata.privacy_operator = true` for case operations, or `app_metadata.privacy_legal_reviewer = true` for legal review.

Authorization reads only Supabase Auth `app_metadata`; it never trusts editable `user_metadata`, profile fields, hub preference, or browser-supplied role values. A legal reviewer can access the queue and record the acceptance-evidence review, but cannot perform ordinary case-management actions unless separately assigned the operator claim.

Role claims must be provisioned by a trusted Supabase Auth administrator using a server-side administrative process. There is no self-service role assignment in the Luminar app. No operator or legal reviewer has been assigned by this change.

## Review stages

1. **Received** — operator starts identity verification.
2. **Identity verification** — operator records that the independent identity check has been completed. The UI action records the operator's attestation; it does not verify identity automatically.
3. **In progress** — operator may refer the case to legal review.
4. **Awaiting legal review** — legal reviewer may record the decision regarding acceptance evidence for a deletion request. The reference must be a controlled legal citation or internal opinion reference; free-form notes and personal data are not accepted.
5. **Manual fulfillment** — for non-deletion requests only, an operator must explicitly authorize manual fulfillment before recording a completion outcome.

## Acceptance evidence decision

The legal reviewer can append one of two audited decisions for a deletion request:
- `preserve_acceptance_evidence`, with a documented legal reference and a retention period in days.
- `preservation_not_required`, with a documented legal reference and no retention period.

These entries are review evidence only. They do not approve or update `data_retention_policy_registry`, do not change the foreign key on `user_legal_acceptances.user_id`, and do not preserve or delete records. The current FK still uses `ON DELETE CASCADE`; a separate, reviewed migration must decide and implement how the acceptance ledger survives account closure.

The new preparation layer builds an in-memory evidence candidate only after an explicit approved-policy input, verifies the exact document SHA-256, and replaces the raw subject UUID with a separate HMAC fingerprint. It does not persist the candidate or read approval from the live registry; the approval input is a forward contract because approval provenance is not yet modeled in the database. It does not calculate expiry.\n\nOther retention categories remain pending. Even after an acceptance-evidence review is recorded, a deletion request stays in legal review and cannot be resumed, authorized for manual fulfillment, or completed by this workflow.

See docs/LEGAL_ACCEPTANCE_EVIDENCE_CONTRACT.md and ADR-0005 for the preparation contract and activation gates.\n\n## Audit and security

- `privacy_request_events` is RLS-enabled and has no client-role grants.
- Only the server's Supabase secret role can read or append events.
- The table is append-only: update/delete privileges are not granted and a mutation trigger rejects updates/deletes.
- `apply_privacy_request_review` is a SECURITY INVOKER function with EXECUTE granted only to `service_role`; it locks each request, enforces allowed state transitions, and writes the event and state update in one transaction.
- No free-text notes, email addresses, phone numbers, document contents, tokens, or credentials are stored in the audit event.
- The subject user's UUID and the actor's UUID are visible only in the restricted admin queue/audit data.
- The user-facing Privacy Center continues to read only its own request rows and never reads internal events.

## Explicitly unavailable

- Account deletion, acceptance-ledger deletion, token revocation, asset erasure, analytics deletion, and retention jobs.
- Automated retention/disposition.
- Legal approval of retention periods or bases by Luminar engineering.
- Automatic identity verification or automatic execution of manual fulfillment.

No production deployment or PR merge is part of this implementation.
