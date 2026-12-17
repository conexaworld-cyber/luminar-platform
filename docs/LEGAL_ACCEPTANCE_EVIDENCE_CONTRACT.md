# Legal acceptance evidence — preparation contract

**Status:** Non-operational engineering preparation. Not a retention policy, legal opinion, or archive.

## Current source data

public.user_legal_acceptances stores:

- id, user_id, and document_version_id;
- action (accepted_terms or acknowledged_privacy);
- locale and occurrence timestamp.

public.legal_document_versions stores the document type, version, full text, and registered SHA-256 digest. The acceptance ledger's Auth-user FK currently uses ON DELETE CASCADE.

## Candidate record

buildLegalAcceptanceArchiveCandidate creates an in-memory candidate with:

| Field | Purpose |
| --- | --- |
| Source acceptance ID | Traceability to the originating ledger row |
| Subject fingerprint | HMAC-SHA-256 of the Auth UUID; no raw user UUID or email in the candidate |
| Key version | Identifies which independent HMAC key generated the fingerprint |
| Acceptance metadata | Action, locale, and occurrence timestamp |
| Document snapshot | Exact text, version ID, type, version label, and verified SHA-256 |
| Policy approval | Legal basis, approval reference/time, archive disposition, and retention days |
| Preparation timestamp | When the candidate was built; not a retention trigger |

The HMAC key must be a dedicated server-only secret of at least 32 bytes. It must not reuse LEGAL_CONSENT_SIGNING_SECRET. The fingerprint is pseudonymous personal data and must remain access-controlled.

## Preconditions enforced by the builder

- Exact UUID shape for source and document references.
- Acceptance/document-version relationship matches.
- Action type matches Terms or Privacy Notice.
- Document is not a draft.
- Full document text hashes to the registered SHA-256.
- Policy key is legal_acceptance_evidence, approval status is approved, and disposition is archive.
- Positive, bounded retention period and controlled legal/approval references are present.
- Approval, acceptance, and preparation timestamps are parseable.

## Explicit non-behavior

The candidate builder does not read from Supabase, write to any table, copy rows, update the retention registry, change a foreign key, create an expiry date, trigger account deletion, or preserve live data. Its policy input is a forward contract because the current retention registry does not hold the required approval provenance.

The live category remains pending_legal_review with no approved period. The live ON DELETE CASCADE relationship remains unchanged. Account deletion remains blocked.

## Required before operational archive

1. Legal approval of the purpose, legal basis, retention trigger, and period.
2. Apply and security-review the versioned approval-history migration after the application authorization flow is ready.
3. A server-only, append-only archive table with no cascading Auth-user FK and no client grants.
4. Independent key storage, rotation, recovery, and retirement procedures.
5. Transactional or otherwise verifiable archive-before-delete orchestration, with completeness and digest verification.
6. pgTAP isolation, append-only, duplicate, hash-integrity, and deletion-gate tests plus a security review.
