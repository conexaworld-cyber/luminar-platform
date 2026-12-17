# ADR-0006 — Versioned retention policy review history

- **Status:** Proposed schema and test contract; not applied to the live Supabase project.
- **Date:** 17 December 2026.
- **Scope:** Legal review evidence for data-retention policies.

## Context

The existing retention registry is a catalog of data categories. Its rows remain pending legal review and do not contain a structured approval reference, legal approval document digest, reviewer actor, or revision history. A per-request privacy review event is not a substitute for a policy-level decision.

## Decision

Add a separately versioned, append-only review event table keyed by policy category.

Each row captures the policy category snapshot, the reviewer actor and role, revision number, decision, reviewed trigger, approved disposition/period where applicable, legal-basis and approval references, and SHA-256 digest for the approval document.

The database contract enforces:
- reviewer role is exactly `privacy_legal_reviewer`;
- the category snapshot matches the retention registry;
- each policy uses sequential, unique revisions protected by a transaction advisory lock;
- approval decisions require an approved disposition, a bounded positive period, an approval-document digest, and a database-generated approval timestamp;
- non-approved decisions cannot carry an active period or disposition;
- events are append-only and cannot be updated, deleted, or truncated by `service_role`;
- only `service_role` can read or append; client roles receive no grants;
- the latest-review view uses `security_invoker = true` and is server-only.

Reviewer UUID is stored as restricted audit metadata without a foreign key to `auth.users`, avoiding cascade deletion of the review history if a reviewer account is later removed.

## Important separation

The legacy `data_retention_policy_registry` is not automatically updated by this history table. A policy review decision is not a retention executor, archive implementation, or account-deletion authorization. Any future application must read the latest review revision and act only when its decision is `approved`; a newer `rejected`, `changes_requested`, or `withdrawn` revision supersedes an earlier approval.

No actual policy is approved by this change. Test approvals use dummy references and are wrapped in rollback-only pgTAP tests.

## Candidate preparation integration

The in-memory legal acceptance evidence candidate now requires the fields of a latest approved review: revision, reviewer identity/role, legal references, approval-document SHA-256, reviewed retention trigger, disposition, and approved period. It still does not query the database or persist the candidate. The caller must supply only the latest server-only review row.

## Not implemented

- Applying this migration to the live Supabase database.
- An admin UI or RPC to create policy review records.
- A production approval for any data category.
- An operational evidence archive, expiry calculation, retention worker, or account deletion.
- A change to the existing `user_legal_acceptances.user_id ON DELETE CASCADE` foreign key.

No deploy or PR merge is part of this change.
