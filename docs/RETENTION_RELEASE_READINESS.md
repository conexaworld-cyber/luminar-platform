# Retention release readiness gate

**Status:** Pure evaluator and read-only administrative report connected in the Luminar branch. No retention execution, policy write from the report, or account-deletion operation is connected.

## Purpose

`src/lib/privacy/retention-release-readiness.ts` checks whether the evidence required for a future, separately reviewed replacement of the fail-closed Auth deletion guard is complete. It returns blockers; it does not perform the release.

The evaluator is deliberately conservative. Missing, duplicate, unexpected, unapproved, stale/non-approved, or partially evidenced categories keep the gate closed.

## The ten required categories

The keys mirror the seed inventory in `20261217001121_create_privacy_request_and_retention_registry.sql`:

1. `auth_identity` — account identity and authentication metadata.
2. `profile_workspace` — profile and workspace records.
3. `marketplace_credentials` — marketplace OAuth tokens and connection secrets.
4. `marketplace_operational` — marketplace imports, catalog and performance data.
5. `generated_assets` — generated images, videos and derived files.
6. `credit_financial_ledger` — credits, subscriptions, payments and financial evidence.
7. `legal_acceptance_evidence` — versioned terms and privacy acknowledgements.
8. `privacy_request_evidence` — privacy-rights request workflow metadata.
9. `security_audit_logs` — security events and access audit records.
10. `product_analytics` — product analytics and diagnostic events.

This is a scope checklist, not a claim that every listed subsystem is already implemented or stores records today.

## Evidence required per category

The caller must provide the category inventory and the latest decision from `data_retention_policy_latest_review` (never an older event from the append-only history). Each category must have:

- A latest legal decision of `approved`.
- A valid positive retention period, a supported disposition and the approval-document SHA-256.
- Verified implementation, reconciled data inventory, passing lifecycle tests, an assigned accountable owner and operational monitoring.

The evaluator rejects missing categories, duplicate keys and keys outside the ten-category registry. A newer `rejected`, `changes_requested` or `withdrawn` decision therefore keeps the category blocked.

## Global release prerequisites

In addition to all ten category checks, the caller must prove:

- The legal-acceptance archive migration is live in the target environment.
- Every source acceptance has been reconciled to an archived record and independently verified (an empty source set must itself be reconciled).
- An independent security review is complete.
- A separate migration that would replace the deletion barrier has been reviewed.

## Safety boundary

Even when every input is true, the result only sets `canRequestSeparateGuardReleaseReview`. The returned `accountDeletionEnabled` is always `false`.

No policy is approved by this code. No retention period or legal basis is inferred. No record is archived, deleted, anonymized, or altered. No Auth trigger is changed. A human-reviewed, separately authorized migration and operational release are still required.

## Validation

The Vitest suite covers the complete ten-key inventory, current-review supersession, duplicate/missing/unexpected categories, each technical proof, approval evidence, global prerequisites, and the invariant that account deletion remains disabled.

## Read-only administrative integration

The route `/admin/retention` now loads the registry and the `data_retention_policy_latest_review` view through the server-only Supabase admin client, after the existing confirmed-session, 15-minute freshness and server-managed legal-reviewer checks.

The report is built by `src/lib/privacy/retention-readiness-report.ts` and displayed above the legal review cards. It also probes availability of the source acceptance ledger and evidence archive and shows exact row counts where those queries succeed. The report never treats matching counts as proof of cryptographic integrity.

No durable technical-attestation registry exists yet. The adapter therefore supplies `technicalEvidence: null` for every category and records zero categories with technical evidence. Independent security review and separate deletion-guard release review also remain unrecorded. Those controls are not inferred from code presence or CI success.

If the versioned review view is missing or unavailable but the service role can read the inventory, the route displays the categories with no verifiable current review and hides decision forms. If inventory access is unavailable, the report remains unavailable rather than fabricating categories. The current live project also lacks service-role SELECT on the legacy registry; the branch review-history migration adds that grant, but until that migration is applied the app cannot read the registry through its runtime client.

The current live Supabase snapshot (checked 16 December 2026, local project time) has the ten-category registry, all ten categories pending legal review, zero approved policies, zero acceptance rows, and no versioned-review or evidence-archive migration applied. The runtime service role cannot yet SELECT the legacy registry; migration `20261217011000` in the branch grants the required server-side read. Auth remains disabled, so the administrative route is not currently accessible.

## Validation

The Vitest suite covers the pure evaluator and its server-data adapter, including the invariant that neither matching row counts nor legal approval alone create operational readiness. Browser CI continues to verify the Auth-disabled route exposes no forms or buttons.


## Versioned operational evidence register

The branch now proposes a separate append-only journal for operational proof:
`public.data_retention_operational_evidence_events`, migration
`20261217020000_create_retention_operational_evidence_registry.sql`.

Each of the ten governed categories can receive one current attestation for each of these five checks:

- `implementation_verified`
- `data_inventory_reconciled`
- `lifecycle_tests_passed`
- `accountable_owner_assigned`
- `monitoring_enabled`

### Submission and independent validation

A user with the server-managed `app_metadata.privacy_operator` claim submits a controlled reference, the SHA-256 digest of the referenced artifact, and a future validity date. The submitter is recorded as the accountable owner for that attestation revision.

A separate user with `app_metadata.privacy_evidence_reviewer` may validate or reject the exact latest submission. The database guard prevents self-review, a second decision for the same submission, review of an older superseded revision, skipped revision numbers, and a new revision while the prior one is still pending. The existing `privacy_legal_reviewer` role remains independent and retains only its legal-policy decision scope.

The event table is RLS-enabled, server-only, and append-only, with no client-role grants and no UPDATE, DELETE or TRUNCATE privilege for `service_role`. Actor and owner UUIDs are retained as restricted audit metadata without a foreign key to `auth.users`, so account offboarding does not cascade-delete the audit trail. The current-state view uses `security_invoker = true` and is also server-only.

This protects the ledger against the normal application roles and code paths. It is not tamper-proof against a Supabase project owner/superuser who can change the schema, disable triggers or alter the table. The branch does not yet provide external WORM storage, independent signing or cryptographic anchoring outside the same administrative trust domain. Do not describe it as inviolable against infrastructure administrators.

### What counts toward readiness

Only the latest submitted revision, with administrative status `validated` and a validity date later than the report's current time, counts as technical proof. Pending, rejected, expired, missing, or unavailable evidence stays false. A newer submission immediately supersedes an earlier validation until the newer revision is independently reviewed.

The interface displays the current proof, owner/reviewer identifiers in shortened form, controlled references, digests, validity dates and a recent event history. The full count remains visible even when the interface limits the history list to the 500 most recent events.

The register stores the reference and SHA-256 digest, not the referenced file itself. Operators must keep artifacts in an approved evidence repository and must not paste secrets, access tokens, personal data or confidential content into reference fields.

### Release and deployment boundary

This migration is branch-only until explicitly applied. No operational events or decisions have been seeded. No roles are assigned by the feature, and Auth remains disabled until the existing legal and infrastructure release prerequisites are met. The new role must be assigned by an authorized administrator through server-managed `app_metadata`; user-editable metadata is not accepted.

The register does not itself approve retention policy, determine legal bases or periods, archive acceptance evidence, execute retention, or release the account-deletion guard. `accountDeletionEnabled` remains hardcoded false. The separate security review, legal review of all ten categories, archive reconciliation, and separately reviewed deletion-guard migration remain global blockers.
