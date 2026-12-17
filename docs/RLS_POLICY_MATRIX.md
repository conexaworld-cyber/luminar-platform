# Tenant Row-Level Security Policy Matrix

Status: aplicado parcialmente. Identity/workspace baseline está no Supabase live. Catálogo Seller, entitlements e grants de marketplace estão em migrations de branch/PR, ainda não aplicadas ao banco hospedado.

## Two independent controls

PostgreSQL grants decide whether a role can reach a table/function. RLS decides which rows that role can access. Both must be intentionally configured for every object exposed through the Data API. A policy does not remove an overly broad GRANT.

- Exposed tenant tables: enable RLS and grant only required operations.
- Signed-out users: no tenant access; revoke anon grants unless a route is explicitly public.
- private schema: do not expose through Data API and do not grant to anon/authenticated.
- Never treat TO authenticated alone as authorization.

## Implemented first-release policies

| Table | RLS | authenticated grants | Effective row policy |
|---|---:|---|---|
| public.profiles | Enabled | SELECT, INSERT, UPDATE | Own user row only |
| public.workspaces | Enabled | SELECT, INSERT | Own personal workspace; creator must equal auth.uid() |
| public.workspace_members | Enabled | SELECT, INSERT | Own membership row; owner insertion only into own personal workspace |

Additional verified restrictions:
- anon has no SELECT/INSERT on these three tables.
- authenticated has no DELETE/TRUNCATE on these tables.
- authenticated has no UPDATE on workspaces or workspace_members.
- provision_personal_workspace(text,text) is SECURITY INVOKER; EXECUTE only for authenticated.
- Function resolves identity using auth.uid(); caller cannot supply user_id/workspace_id/role.
- starting_hub is a preference only and never creates a hub entitlement.

### First-release limitation

The workspace SELECT policy intentionally checks created_by + workspace_type = personal and does not consult workspace_members. The original membership-based SELECT predicate and membership INSERT policy formed recursive RLS evaluation. This was corrected before accepting the migration set. Team-workspace reads require a new reviewed policy/helper design; do not broaden the current predicate informally.

## Per-table policy matrix

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | Own user row (implemented) | Own row (implemented) | Own editable profile fields only (implemented) | No direct client delete |
| workspaces | Own personal workspace (implemented) | Personal workspace created by auth.uid() (implemented) | None in first release | None in first release |
| workspace_members | Own membership row (implemented) | Own active owner membership for own personal workspace (implemented) | None in first release | None in first release |
| hub_subscriptions | Workspace owner/admin under billing visibility policy | Backend/billing only | Backend/billing only | Backend lifecycle only |
| hub_entitlements | Workspace members; expose only safe plan/access fields | Backend only | Backend only | Backend only |
| marketplace_connections | Workspace members or designated integration managers; only safe metadata | Validated OAuth callback/backend only | Backend only for status and connection metadata | Server disconnect workflow only |
| marketplace_connection_grants | Workspace owners/admins or integration managers | Backend only | Backend only | Backend only |
| private.integration_credentials | No Data API access; backend worker only | Backend worker only | Backend worker only | Backend revocation/retention process |
| hub_credit_wallets | Owner/admin or explicitly authorized usage view | Backend only | Backend transaction only | Never direct delete |
| usage_ledger | Workspace members with permitted hub/usage visibility | Backend only | Never update | Never delete ledger entries |
| audit_events | Owner/admin with audit permission; minimize fields | Backend only | Never update | Retention process only |

## Canonical predicates

For current personal workspaces:
- profile ownership: auth.uid() = profiles.id.
- workspace ownership: auth.uid() = workspaces.created_by and workspace_type = personal.
- membership visibility: auth.uid() = workspace_members.user_id.
- initial owner insertion: auth.uid() = workspace_members.user_id, role = owner, status = active, and workspace belongs to auth.uid().

For future team-owned resources, access requires an active membership in the row's workspace. A SECURITY INVOKER subquery may recurse when policy dependencies form a cycle. Map the policy dependency graph before querying another table from USING/WITH CHECK.

## Required policies and constraints

- INSERT: use WITH CHECK to bind rows to auth.uid() or an authorized workspace; personal workspace bootstrap may create only a personal workspace owned by auth.uid().
- UPDATE: require both USING and WITH CHECK; UPDATE also requires a corresponding SELECT policy.
- DELETE: avoid direct client delete for financial, audit, membership and connection records.
- Hub resources: membership alone is insufficient; every protected action checks its own hub entitlement server-side.
- Marketplace resources: connection active + exact connection grant + valid workspace membership are required.
- Views: use security_invoker where supported or keep them in an unexposed schema with grants revoked.
- Functions: explicitly control EXECUTE; PostgreSQL may grant EXECUTE to PUBLIC by default.
- No broad service_role use in application request paths.

## Negative test matrix

- [x] User A can read their own profile and personal workspace.
- [x] User B cannot read User A profile or workspace.
- [x] Repeated provisioning returns the same personal workspace and one owner membership.
- [x] User B cannot insert a membership into User A workspace.
- [x] Anonymous grant absence verified for initial identity tables.
- [ ] Cross-workspace SELECT/INSERT/UPDATE/DELETE tests for every future tenant table.
- [ ] Seller-only/Affiliate-only/both entitlement isolation.
- [ ] Workspace owner/admin/member team operations.
- [ ] Browser roles cannot read credentials or execute privileged functions.

## Test tooling

- A rollback-only two-user SQL transaction passed against the new database; no test rows remained.
- A pgTAP file is versioned at supabase/tests/identity_workspace.test.sql.
- CLI pgTAP execution has not yet been run. Pin the CLI and validate locally before adding it as a CI gate.
- See docs/DATABASE_BOOTSTRAP.md for the applied migration history and verified grants.

## Implementation gate

Every new table needs explicit grants, RLS and positive/negative pgTAP tests. Future team membership logic must be designed before expanding first-release policies.


## Legal document and acknowledgement tables

| Table | RLS | anon | authenticated | service_role |
|---|---:|---|---|---|
| public.legal_document_versions | Enabled | SELECT current published only | SELECT current published only | administrative |
| public.user_legal_acceptances | Enabled | None | SELECT own rows only | SELECT/INSERT only |

The ledger's authenticated INSERT policy and GRANT were removed. The earlier user-callable recording RPC was dropped. The only write path is a server-only helper after PKCE/email verification and HMAC validation. The helper verifies the existing rows after an idempotent insert. authenticated has no UPDATE/DELETE/TRUNCATE; service_role has no UPDATE/DELETE/TRUNCATE. The HMAC proof contains no email in clear text and is limited to 24 hours.

The two current rows in legal_document_versions are drafts; therefore they are not visible through the Data API and cannot be accepted as current documents. Do not change a draft to published until the legal text is completed and approved.


## Incremento versionado — Catálogo Seller (não aplicado ao banco live)

| Tabela | RLS proposto | authenticated | service_role | Observação |
|---|---:|---|---|---|
| marketplace_connections | Enabled | SELECT somente se membership ativa | SELECT/INSERT/UPDATE | Sem tokens ou segredos OAuth |
| seller_products | Enabled | SELECT somente se membership ativa | SELECT/INSERT/UPDATE | Produto canônico do workspace |
| seller_marketplace_listings | Enabled | SELECT somente se membership ativa | SELECT/INSERT/UPDATE | FKs compostas vinculam produto e conexão do mesmo workspace |
| seller_catalog_sync_events | Enabled | SELECT somente se membership ativa | SELECT/INSERT | Append-only por grants e triggers; sem UPDATE/DELETE/TRUNCATE |

As quatro tabelas estão apenas na migração de branch `20261217030000_create_seller_catalog_core.sql`; não existem no Supabase live. A policy consulta `workspace_members` por `workspace_id`, `auth.uid()` e `status = active`, sem consultar `workspaces`, para evitar ciclo de RLS. O browser não tem grants de escrita. Antes de qualquer operação via `service_role`, o backend deve validar sessão, membership, entitlement Seller e conexão/capacidade exata. Testes pgTAP versionados em `supabase/tests/seller_catalog.test.sql`, ainda não executados.


## Incremento de branch — entitlements e grants de marketplace

| Objeto | RLS | Browser roles | Backend confiável |
|---|---:|---|---|
| private.hub_subscriptions | Enabled | Sem USAGE/SELECT/INSERT/UPDATE | SELECT/INSERT/UPDATE, sem DELETE/TRUNCATE |
| public.hub_entitlements | Enabled | Sem grants diretos; função booleana restrita | SELECT/INSERT/UPDATE, sem DELETE/TRUNCATE |
| public.marketplace_connection_grants | Enabled | Sem grants diretos; função booleana restrita | SELECT/INSERT/UPDATE, sem DELETE/TRUNCATE |

- has_active_hub_entitlement só retorna booleano depois de verificar auth.uid(), membership ativa, status e janela efetiva do hub.
- has_marketplace_connection_capability exige entitlement do hub, conexão ativa e grant exato não revogado para workspace + conexão + hub + capability.
- Os helpers SECURITY DEFINER usam search_path vazio e EXECUTE apenas para authenticated; tabelas sensíveis não são expostas por SELECT ao browser.
- O helper server-only também aplica o papel da membership: analyst pode ler, mas não executar operações de escrita.
- pgTAP cobre isolamento de hubs/workspaces, expiração, suspensão, grants revogados, conexão inativa e privilégios das tabelas/funções.

Esses objetos permanecem somente na PR/branch; não foram aplicados ao Supabase live.


## Incremento branch-only — carteira, reservas e ledger de créditos

| Objeto | RLS | Browser roles | Backend confiável |
|---|---:|---|---|
| hub_credit_wallets | Enabled | Sem grants diretos; leitura de saldo por RPC | SELECT; sem DML direto |
| credit_reservations | Enabled | Sem grants diretos; reserva/liquidação por RPC | SELECT; sem DML direto |
| usage_ledger | Enabled | Sem grants diretos; sem mutação | SELECT; sem DML direto; triggers bloqueiam UPDATE/DELETE/TRUNCATE |

- `get_hub_credit_balance` retorna somente disponível/reservado após validar `auth.uid()` e membership ativa.
- `reserve_hub_credits` valida membership, papel não analyst, entitlement efetivo e saldo dentro da mesma transação, com lock na carteira e chave de idempotência.
- `settle_hub_credit_reservation` captura o custo real ou libera a reserva; reserva em andamento pode ser liquidada após suspensão/expiração do entitlement.
- `grant_hub_credits` é executável apenas por `service_role`, exige entitlement efetivo e registra grant no ledger atomicamente.
- Os objetos estão somente na PR/branch; não foram aplicados ao Supabase live.


A reserva não aceita quantidade de créditos do cliente. O PostgreSQL calcula o valor a partir de `hub_operation_credit_costs`, catálogo server-managed que começa vazio. Operações sem custo configurado são bloqueadas.


| hub_operation_credit_costs | Enabled | Sem SELECT/INSERT/UPDATE | SELECT/INSERT/UPDATE, sem DELETE/TRUNCATE |
| settle_hub_credit_reservation | N/A | Sem EXECUTE | EXECUTE apenas para service_role |
