# Supabase — bootstrap da identidade Luminar

Status: migrações aplicadas e verificadas em 2026-12-16.

## Projeto

- Nome: luminar-platform
- Project ref: iyckoxyjjnsuaykcjzee
- Organização: conexaworld
- Região: sa-east-1 (São Paulo)
- PostgreSQL: 17
- Estado observado: ACTIVE_HEALTHY
- URL: https://iyckoxyjjnsuaykcjzee.supabase.co
- Cotação apresentada antes da criação: US$ 0/mês.

O projeto é independente do Supabase legado. Nenhuma chave privilegiada foi adicionada ao Git.

## Migrações aplicadas

| Versão | Arquivo | Objetivo |
|---|---|---|
| 20261216231620 | create_identity_workspace_core | Perfil, workspace pessoal, membership owner, RLS e função idempotente |
| 20261216231717 | tighten_identity_workspace_table_privileges | Grants mínimos para as três tabelas |
| 20261216231752 | index_workspace_members_user_fk | Índice de suporte à FK user_id |
| 20261216231846 | remove_unneeded_workspace_row_lock | Remove lock que exigiria UPDATE em workspaces |
| 20261216231905 | remove_workspace_membership_policy_recursion | Elimina recursão entre políticas de workspaces e memberships |
| 20261216231940 | revoke_default_public_grants_postgres | Remove grants padrão de anon/authenticated para objetos public criados por postgres |

## Esquema live da primeira versão

### public.profiles
- id PK e FK para auth.users.
- full_name opcional, 2–120 caracteres se preenchido.
- starting_hub: seller, affiliate ou both. É preferência de navegação, não entitlement.
- created_at e updated_at.

### public.workspaces
- id UUID.
- name padrão "Meu espaço".
- workspace_type limitado a personal na primeira versão.
- created_by FK para auth.users.
- Índice único parcial garante no máximo um workspace pessoal por usuário.
- created_at e updated_at.

### public.workspace_members
- workspace_id + user_id como chave primária.
- role: owner, admin, analyst ou member.
- status: active, invited ou suspended.
- Índice único parcial garante no máximo um owner por workspace.
- Índice em user_id suporta o caminho de FK/cascade.

## Autorização efetivamente aplicada

- RLS habilitado nas três tabelas.
- profiles: SELECT/INSERT/UPDATE apenas na própria linha.
- workspaces: SELECT e INSERT para o dono do workspace pessoal; authenticated não recebe UPDATE/DELETE.
- workspace_members: SELECT da própria membership; INSERT de owner ativo apenas para workspace pessoal criado pelo próprio usuário.
- anon não tem SELECT/INSERT nas três tabelas.
- provision_personal_workspace(text,text) é SECURITY INVOKER, com search_path vazio e identidade derivada de auth.uid(). EXECUTE é concedido somente a authenticated.
- A política de SELECT de workspaces usa created_by + workspace_type personal e não depende de workspace_members, evitando recursão RLS. Team workspace exige política própria.

## Verificações executadas

- list_migrations confirmou as seis versões acima.
- list_tables confirmou as três tabelas e RLS enabled.
- Consultas de privilégios confirmaram grants mínimos, sem DELETE/TRUNCATE para authenticated e sem SELECT/INSERT para anon.
- Função verificada como SECURITY INVOKER, search_path vazio, EXECUTE apenas para authenticated.
- Teste transacional com dois usuários sintéticos confirmou idempotência, leitura do próprio workspace, isolamento de workspace/perfil e bloqueio de membership cross-workspace. O teste terminou em ROLLBACK; nenhum dado de teste permaneceu.
- Advisors: checks de segurança/performance/saúde completos; o índice de FK não usado é apenas informativo enquanto não há dados.

## Limitação conhecida de default privileges

Os default privileges do role postgres em public foram endurecidos para revogar anon/authenticated de futuras tabelas, funções e sequences criadas por postgres.

A tentativa equivalente para supabase_admin foi recusada pelo PostgreSQL com permission denied. Migrações futuras devem ser executadas por fluxo que crie objetos sob postgres ou aplicar REVOKE e GRANT explícitos no mesmo arquivo para cada objeto. Nunca presumir que RLS, por si só, remove GRANT. Verificar privilégios efetivos após cada migração.

## Ainda não implementado

- Auth frontend/SSR/PKCE conectado.
- Signup que invoque automaticamente o provisionamento.
- SMTP próprio/domínio de envio verificado.
- Assinaturas, entitlements, créditos, billing e ledger.
- Conexões marketplace, grants e tokens.
- Schema private, KMS e envelope encryption.
- Workspaces team e políticas multi-membro.
- Execução pgTAP pelo CLI local. O teste está versionado; a execução ficará habilitada após fixar a CLI e preparar o ambiente local, sem usar produção para teste.

## Operação

- Não apontar o projeto legado para este banco.
- Nunca commitar publishable key ou SUPABASE_SECRET_KEY.
- Toda nova tabela exposta exige GRANT explícito, RLS e teste positivo/negativo.
- Não realizar deploy sem autorização expressa.


## Legal documents and append-only acknowledgement ledger (subsequent migrations)

The project now has ten live migration versions, including four legal-document migrations:
- 20261216234439 — create_versioned_legal_acceptance_registry
- 20261216234457 — index_legal_acceptance_document_fk
- 20261216234546 — store_versioned_legal_document_content
- 20261216234939 — restrict_legal_acceptance_writes_to_server

Additional live tables:
- public.legal_document_versions — two draft records (Terms and Privacy), with full content and SHA-256 hashes. No document is published/current.
- public.user_legal_acceptances — append-only history keyed by user and document version.

The catalogue exposes only published/current rows to anon/authenticated. The ledger exposes SELECT of the caller's own records to authenticated, but no client INSERT, UPDATE, DELETE or TRUNCATE. service_role has SELECT/INSERT only and is invoked only by a server-only callback/action after checking a signed HMAC proof, a confirmed email and the exact current document versions. The old RPC record_signup_legal_acceptances(uuid[]) was dropped; no client-callable write function remains.

The signup timestamp is taken from the signed proof. The post-login legal review flow uses a server-generated timestamp. The privacy acknowledgement is a distinct event and is not a universal processing consent.

Advisors report complete security/performance/health checks; remaining index warnings are informational for an empty database. A rollback-only legal ledger test was executed; checks included the publication filter, least-privilege grants, action mapping, cross-user isolation and denial of direct authenticated writes. After rollback, there were zero test users, zero ledger rows, zero published versions and two draft versions.
