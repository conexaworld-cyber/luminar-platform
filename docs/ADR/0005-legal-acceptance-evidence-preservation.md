# ADR-0005 — Legal acceptance evidence preservation

- **Status:** Proposed engineering contract; not approved for activation.
- **Date:** 17 December 2026.
- **Scope:** user_legal_acceptances and account-closure governance.

## Context

The current legal acceptance ledger stores the user ID, legal document version, action type, locale, and occurrence timestamp. Its user_id foreign key points to auth.users(id) with ON DELETE CASCADE. Deleting an Auth user therefore cascades to the acceptance ledger.

The versioned document registry stores the exact document text and SHA-256 digest. The retention registry contains the legal_acceptance_evidence category, but its approval status is still pending_legal_review, its retention period is null, and it has no approved disposition. A per-request legal review event is not the same thing as approval of the platform-wide retention policy.

## Decision

Do not change the live foreign key, create an operational archive, add an Auth deletion trigger, or enable account deletion in this step.

Add only an in-memory candidate builder with these invariants:

1. It requires an explicitly approved archive policy input, a controlled legal-basis reference, a separate approval reference, an approval timestamp, and a positive retention period.
2. It verifies that the acceptance points to the exact document version, the action matches the document type, and the registered SHA-256 matches the full document text.
3. It includes the exact document snapshot and acceptance metadata in the candidate.
4. It replaces the raw Auth user UUID with an HMAC-SHA-256 fingerprint using a dedicated secret, domain separation, and an explicit key-version label. This is pseudonymization, not anonymization.
5. It returns an object marked candidate_only_not_persisted. It has no database, network, filesystem, or deletion side effects.
6. It does not calculate an expiry timestamp. The current retention trigger is not precise enough to derive one safely.

The TypeScript approval type is a forward contract. The current database registry does not yet store the independent approval provenance required to instantiate it safely.

## Future archive requirements (not implemented)

A separately reviewed database design must decide:

- Whether the archive stores a source acceptance ID, HMAC subject fingerprint, immutable document version reference plus content snapshot/hash, action, locale, and occurrence timestamp.
- How approval provenance and policy version are represented in the database.
- How the fingerprint secret is stored, rotated, versioned, and eventually retired.
- How a retention trigger is defined and how the end of the period is calculated.
- How archive completeness and digest integrity are checked before account closure.
- Whether a database-level deletion guard or another supported Auth lifecycle mechanism is needed.

Any future archive table must be inaccessible to anon and authenticated, have RLS enabled, grant only the minimum server permissions, and be append-only. It must not have a cascading foreign key to auth.users. Any reference to the legal document registry must prevent deletion of a version still needed by archived evidence.

## Rejected for now

- **Changing CASCADE to RESTRICT:** safer as a temporary deletion barrier, but it does not itself preserve the evidence or define the user-facing lifecycle.
- **ON DELETE SET NULL:** would lose the direct account relationship without creating a sufficient evidence record or approved disposition.
- **An automatic trigger on auth.users:** introduces lifecycle coupling and transaction/operational behavior that needs platform-specific and legal review before activation.
- **Using the consent-token signing secret:** rejected because subject fingerprinting is a separate cryptographic purpose and needs independent key management.

## Activation gates

No account deletion can proceed until legal counsel approves the policy and retention trigger, the archive design and migration are reviewed, an end-to-end preservation test passes, security review confirms access isolation and key handling, and deletion remains blocked until archive verification succeeds.

No production migration or deployment is part of this ADR.
