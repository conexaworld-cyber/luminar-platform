# Retention policy review history

**Status:** Schema proposal in the Luminar branch; migration not applied to the live Supabase database.

## Inventory versus review decisions

`data_retention_policy_registry` remains the inventory of the ten data categories. A new `data_retention_policy_review_events` table records legal review decisions as append-only, sequential revisions.

Each review snapshot includes the category, processing purpose, reviewed retention trigger, disposition and period when approved, legal-basis reference, approval reference, approval-document SHA-256, reviewer identity/role, and database timestamps.

## Review decisions

The allowed decisions are `approved`, `rejected`, `changes_requested`, and `withdrawn`. A decision applies to one policy revision. The next review must use the next sequential revision. The latest decision is exposed only through a server-only `security_invoker` view.

A later non-approved revision supersedes an earlier approval for current-policy purposes. Do not use an old approved revision after a newer decision exists.

## Security

- RLS is enabled.
- `anon` and `authenticated` receive no grants.
- `service_role` receives only SELECT and INSERT.
- The history has append-only update/delete protection; TRUNCATE is not granted.
- Reviewer UUID is audit metadata and has no cascading FK to `auth.users`.
- A database trigger checks that the recorded category snapshot matches the inventory and serializes revision allocation.
- The view has `security_invoker = true` and is accessible only to `service_role`.

The backend must validate the reviewer from server-managed `app_metadata` before inserting. The database role alone does not authenticate the human reviewer; this migration does not add an admin route or assign roles.

## Separation from execution

The inventory table remains unchanged and pending. Recording a review is not an archive, does not calculate expiry, does not create a retention job, and does not permit account deletion. The evidence preparation module requires the latest approved review row, but still only returns an in-memory candidate.

The live `ON DELETE CASCADE` on `user_legal_acceptances.user_id` is unchanged. Account deletion remains blocked.


## Internal review console

The route `/admin/retention` is server-rendered and requires a confirmed, recent Supabase Auth session plus one appropriate server-managed claim in `app_metadata`. `privacy_legal_reviewer` is required to register legal decisions; `privacy_operator` may submit operational evidence; `privacy_evidence_reviewer` may independently validate/reject evidence. The operational reviewer does not gain access to the subject-request queue. Each server action rechecks its specific role.

An approval requires a legal-basis reference, approval reference, SHA-256 digest of the approval document, reviewed retention trigger, disposition, and a positive bounded period. Rejections, requested changes, and withdrawals cannot carry an active period or disposition. Withdrawal is only available when the latest review is still approved.

The form stores references and hashes, never the legal document itself. No reviewer role is provisioned by this change. With Auth disabled or the migration absent, the route remains blocked and shows no active form.


## Evidence archive integration

The branch also contains a server-only, append-only `legal_acceptance_evidence_archive` proposal. Each archive row captures the exact source acceptance metadata and immutable legal-document text snapshot, a HMAC subject fingerprint, plus the exact approved policy revision that authorized `archive`. No raw Auth user UUID or email is stored in the archive.

The insert RPC is idempotent and rechecks the source acceptance, document hash and latest approved archive policy. A separate verifier recomputes the document and record hashes and checks the referenced historical review decision. An older archive remains verifiable after a later policy review supersedes the earlier approval; that later review prevents new archive rows until a new approved revision exists.

The server-only worker is implemented at `src/lib/legal/archive-acceptance-evidence.ts`. It verifies already archived rows, archives missing acceptances and verifies each new row. It requires the dedicated server-only `LEGAL_EVIDENCE_SUBJECT_HMAC_SECRET` and `LEGAL_EVIDENCE_SUBJECT_HMAC_KEY_VERSION`, neither of which is provisioned in this environment.

The branch migration also blocks direct deletion of source acceptance rows and blocks both physical Auth user deletion and Auth soft deletion. This is a fail-closed guard for all accounts, not an automatic delete-after-archive flow. It remains unapplied to the live database until a separate deployment decision.


## Operational evidence review

The branch proposes a separate `data_retention_operational_evidence_events` ledger for five operational checks per category. This does not alter the legal decision history. Operators are responsible for submissions; a dedicated evidence reviewer must assess and record a decision for the exact latest revision. Only validated, non-expired submissions count toward the readiness report.

The operational ledger is append-only for normal application roles and guards UPDATE/DELETE/TRUNCATE. It is not inviolable against the Supabase project owner or database superuser; external WORM/independent anchoring is not yet implemented. See ADR-0008 and the controlled role-provisioning runbook.

Migration `20261217020000_create_retention_operational_evidence_registry.sql` remains branch-only and unassigned to live Auth roles.
