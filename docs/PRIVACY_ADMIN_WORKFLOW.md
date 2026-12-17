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

The branch now includes an append-only evidence archive schema, a service-role-only idempotent archive RPC, an independent verifier for document and record hashes, and a server-only batch worker. The worker requires the latest approved archive policy and a separate HMAC secret; it never deletes source acceptance rows. The archive migration remains unapplied to the live database.

The branch also adds database guards against direct acceptance-ledger deletion, physical Auth user deletion and Auth soft deletion. These fail-closed guards are not active in the live project until the migration is approved and applied. Other retention categories remain pending. A deletion request cannot be completed by this workflow.

See docs/LEGAL_ACCEPTANCE_EVIDENCE_CONTRACT.md and ADR-0005 for the preparation contract and activation gates.

## Audit and security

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


## Retention policy review console

The internal route `/admin/retention` lists the data-retention categories, latest legal review and operational-evidence status. It requires a confirmed email, recent sign-in and one server-managed claim in `app_metadata`: `privacy_operator`, `privacy_evidence_reviewer` or `privacy_legal_reviewer`. An operational evidence reviewer can access this governance route without access to the subject-request queue. A privacy operator may submit evidence; only the legal reviewer may record legal policy decisions; only the evidence reviewer may validate/reject operational evidence.

Each decision is inserted as the next append-only revision. An approval requires a period, disposition, reviewed trigger, legal-basis reference, approval reference, and SHA-256 digest of the approval document. A newer non-approved revision supersedes an earlier approval. The form stores no legal-document content and does not activate retention jobs or account deletion.

The route remains blocked while Auth is disabled or the policy-review migration is absent. No legal reviewer is provisioned by this change.


## Read-only retention readiness report

The `/admin/retention` page includes a readiness report built from the category inventory, latest legal-review view and latest operational-evidence view. It uses the server-only admin client after checking confirmed email, a sign-in in the last 15 minutes and one of the three server-managed claims. The report is not exposed to ordinary hub users. The `privacy_evidence_reviewer` can see this console but cannot access `/admin/privacy`; the privacy operator can submit evidence; the legal reviewer can record legal policy decisions.

The report displays per-category legal blockers and the five current operational controls, plus counts for latest submissions, validated/current, pending, rejected and expired evidence. Only the latest submission with an independent `validated` decision and a future validity date counts as proof. A new submission supersedes prior validation; absent, pending, rejected, expired or unavailable evidence remains false. No implementation or control is inferred from source-code presence or CI status.

A source/archive count match does not prove the archive record's document and canonical-record hashes. Reconciliation remains blocked until a separate trusted process independently verifies each archive. The report also does not infer completion of independent security review or review of a separate guard-release migration.

When the latest-review view is missing, the route may still display the inventory and a blocked report, but suppresses all decision forms. The report is read-only: it does not create review events, launch archive work, change Auth triggers, or enable deletion. Auth remains disabled in the current environment; live Supabase still has ten pending categories, zero approvals, zero source acceptance rows, and no versioned-review/archive migration applied as of 16 December 2026.


## Versioned operational evidence register

The branch adds an append-only server-only event ledger for five checks across the ten retention categories. A privacy operator submits a controlled artifact reference, SHA-256 and future validity date as the accountable owner. A distinct privacy evidence reviewer validates or rejects the exact latest revision; the legal reviewer remains separate.

The database prevents self-review, duplicate decisions, out-of-order revisions, new submissions while the previous version is pending, and update/delete/truncate through normal database roles. The event log stores actor UUIDs as restricted audit metadata without an Auth foreign key. It is append-only for application roles, not tamper-proof against the Supabase project owner/superuser; external WORM or independent anchoring is not part of this branch.

The admin role procedure is documented in PRIVACY_ADMIN_ROLE_PROVISIONING.md. No role has been assigned, Auth remains disabled, the operational migration is not applied live, and no event has been created. The report remains read-only and accountDeletionEnabled remains false.
