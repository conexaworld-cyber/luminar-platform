# Retention release readiness gate

**Status:** Pure engineering evaluator implemented in the Luminar branch. It is not connected to a route, worker, database write, or account-deletion operation.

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

The evaluator is currently a reusable pure module; wiring authoritative live evidence into an admin report is a separate step and must preserve its fail-closed behavior.
