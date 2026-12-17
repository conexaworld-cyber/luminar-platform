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
