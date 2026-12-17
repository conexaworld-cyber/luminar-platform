# Modelo de Dados — Luminar

Status: parcialmente implantado. O Supabase live contém apenas o baseline de identidade (profiles, workspaces e workspace_members). Catálogo Seller, billing, entitlements e grants de marketplace estão versionados em migrations de branch/PR e não foram aplicados ao ambiente hospedado. O estado live está descrito em docs/DATABASE_BOOTSTRAP.md.

## Objetivos

- Uma identidade Supabase Auth por pessoa.
- Workspaces como fronteira de isolamento dos dados de operação.
- Seller e Afiliado como produtos independentes dentro do mesmo workspace.
- Assinaturas, entitlements, limites e créditos separados por hub.
- Conexões de marketplace com escopos e capacidades explícitos.
- Segredos OAuth fora das tabelas consultáveis pelo cliente.
- Segurança aplicada em camadas: autenticação, autorização no servidor, grants, RLS e proteção de segredos.

## Baseline implantada — primeira versão

A primeira migração live contém somente:
- profiles(id, full_name, starting_hub, created_at, updated_at);
- workspaces(id, name, workspace_type, created_by, created_at, updated_at), com workspace_type limitado a personal;
- workspace_members(workspace_id, user_id, role, status, created_at), com PK composta;
- public.provision_personal_workspace(text,text), que deriva a identidade de auth.uid().

Esse baseline é deliberadamente menor que o modelo-alvo abaixo. Os nomes/campos propostos nas próximas seções (por exemplo display_name e personal_owner_user_id) ainda não existem como colunas live. Não gerar tipos ou código de aplicação a partir do ERD futuro antes de confirmar a migração correspondente.

## Fronteiras de schema e API

### auth

O schema gerenciado auth do Supabase é a fonte de verdade para identidade, credenciais, verificação de e-mail e sessões. A tabela auth.users não será replicada nem receberá colunas específicas da Luminar.

### public

Contém somente dados de aplicação que podem ser consultados por operações autenticadas e protegidas por grants mínimos e RLS. Estar em public não significa estar liberado para o Data API: cada tabela, view e função terá exposição e privilégios revisados explicitamente.

O frontend usará o cliente Supabase para Auth. Quando precisar de dados da aplicação, a preferência inicial é obter esses dados pelo servidor Next.js usando a sessão do usuário e as políticas RLS. Chamadas diretas do browser ao Data API só serão habilitadas quando houver uma necessidade clara.

### private

Schema não exposto pelo Data API, destinado a credenciais cifradas, transações OAuth temporárias e funções internas. Não conceder uso geral a anon ou authenticated. Acesso somente por serviços de backend com escopo mínimo e revisão específica.

## ERD lógico

```mermaid
erDiagram
  AUTH_USERS ||--o| PROFILES : has
  AUTH_USERS ||--o{ WORKSPACE_MEMBERS : joins
  WORKSPACES ||--o{ WORKSPACE_MEMBERS : contains
  WORKSPACES ||--o{ HUB_SUBSCRIPTIONS : purchases
  WORKSPACES ||--o{ HUB_ENTITLEMENTS : receives
  HUB_SUBSCRIPTIONS o|--o{ HUB_ENTITLEMENTS : supports
  WORKSPACES ||--o{ MARKETPLACE_CONNECTIONS : owns
  MARKETPLACE_CONNECTIONS ||--o{ CONNECTION_GRANTS : grants
  MARKETPLACE_CONNECTIONS ||--o| INTEGRATION_CREDENTIALS : secures
  WORKSPACES ||--o{ HUB_CREDIT_WALLETS : owns
  HUB_CREDIT_WALLETS ||--o{ USAGE_LEDGER : records
  WORKSPACES ||--o{ AUDIT_EVENTS : records
  AUTH_USERS ||--o{ AUDIT_EVENTS : acts
```

AUTH_USERS representa auth.users, gerenciada pelo Supabase. INTEGRATION_CREDENTIALS fica em private; as demais entidades de aplicação ficam em public, sujeitas à política de exposição descrita acima.

## Entidades e contratos

### profiles

- Chave primária id, igual a auth.users.id e com FK para auth.users.
- Campos de perfil permitidos: display_name, avatar_path, starting_hub, created_at e updated_at.
- starting_hub aceita seller, affiliate ou both e representa somente preferência de navegação.
- Não guardar role, plano, saldo, entitlement ou marketplace token no perfil.
- O e-mail de login permanece no Supabase Auth, não em uma cópia que possa divergir.

### workspaces

- id UUID como chave primária.
- name e workspace_type (personal ou team).
- personal_owner_user_id preenchido apenas para workspace pessoal.
- created_by_user_id e timestamps.
- Um usuário terá no máximo um workspace pessoal, garantido por índice único parcial.
- Workspaces team ficam modelados para evolução, mas convite e gestão de equipes não fazem parte do primeiro fluxo.

### workspace_members

- id UUID, workspace_id FK, user_id FK para auth.users.
- role limitado a owner, admin, analyst ou member.
- status limitado a active, invited ou suspended.
- UNIQUE (workspace_id, user_id).
- A primeira versão cria um único membro owner no workspace pessoal.
- Convites, promoção de papel e transferência de owner serão operações server-side; não haverá escrita livre pelo browser.

### hub_subscriptions

- Uma linha por assinatura externa, associada a workspace_id e hub_id.
- hub_id limitado a seller ou affiliate.
- provider, provider_customer_ref e provider_subscription_ref.
- status de ciclo de vida: incomplete, trialing, active, past_due, canceled ou expired, com transições validadas no backend.
- provider_subscription_ref terá unicidade dentro do provedor.
- Registros financeiros e referências do provedor serão escritos por callbacks verificados e processamento idempotente.

### hub_entitlements

- Representa o acesso efetivo calculado pela Luminar, não a intenção enviada pelo browser.
- Uma linha corrente por workspace_id + hub_id na primeira versão.
- plan_key, status, source_subscription_id, effective_from, effective_until, limits e updated_at.
- limits é JSONB validado pelo servidor contra o catálogo de planos; não recebe valores arbitrários de clientes.
- Estados operacionais: inactive, trialing, active, grace ou suspended.
- Acesso Seller nunca implica acesso Afiliado. Se ambos estiverem contratados, existirão dois entitlements independentes.

### marketplace_connections

- Metadados de uma autorização externa: workspace_id, marketplace_key, external_account_ref, display_label, status, connected_by_user_id, connected_at, last_validated_at e disconnected_at.
- marketplace_key limitado ao catálogo atual: shopee, mercadolivre, amazon, shein e aliexpress.
- Estados: pending_authorization, active, expired, needs_reauth, revocation_pending, disconnected ou error.
- Não incluir access_token, refresh_token, client_secret nem qualquer segredo em texto puro.

### marketplace_connection_grants

- Relação normalizada entre connection_id, hub_id e capability_key.
- Uma autorização pode ter várias capacidades explícitas, mas nenhuma capacidade é inferida apenas porque a conexão está ativa.
- UNIQUE (connection_id, hub_id, capability_key).
- As capacidades possíveis devem vir do catálogo de cada conector; não assumir paridade entre marketplaces.

### private.integration_credentials

- Uma linha por conexão, contendo somente material cifrado: ciphertext, nonce, authentication_tag, wrapped_data_key, key_version, algorithm, token_expires_at, refresh_expires_at e timestamps de rotação.
- Nenhum acesso via Data API. Sem grants para anon/authenticated.
- Chaves mestras ficam fora do PostgreSQL, em um serviço de gerenciamento de segredos/chaves selecionado antes da produção.
- Desenho detalhado em ADR-0003.

### hub_credit_wallets e usage_ledger

- Uma carteira por workspace_id + hub_id.
- Balance em unidade inteira de crédito; nunca float.
- usage_ledger append-only, com workspace_id, hub_id, event_type, credit_delta, quantity, operation_key, idempotency_key, actor_user_id, source_ref e created_at.
- UNIQUE (workspace_id, hub_id, idempotency_key).
- Concessões, consumo, estornos e ajustes passam por operações transacionais do backend.
- Nenhum cliente define seu próprio saldo. A carteira é atualizada atomicamente com a linha de ledger; concorrência e idempotência são requisitos de implementação.
- Políticas de limites mensais podem ser acrescentadas sem misturar carteiras Seller e Afiliado.

### audit_events

- Registra ator, workspace, tipo de evento, tipo e ID do recurso, timestamp e metadados allowlist.
- Não guardar senhas, token, headers Authorization, payload OAuth completo ou conteúdo sensível de webhooks.
- Inserção server-side e trilha imutável; leitura restrita a owner/admin com permissão de auditoria.

## Invariantes de dados

1. Todo registro de negócio multi-tenant carrega workspace_id diretamente ou é alcançado por uma FK cujo caminho de ownership é inequívoco.
2. Uma membership ativa é necessária para acessar dados do workspace.
3. A membership não concede automaticamente acesso comercial a todos os hubs.
4. Uma operação Seller exige entitlement Seller válido; uma operação Afiliado exige entitlement Afiliado válido.
5. Uma operação de marketplace exige conexão ativa e grant exato para a capacidade solicitada.
6. O workspace_id, user_id, role, entitlement, plan, quota e balance nunca são autoritativos quando recebidos do browser.
7. Ledger financeiro/creditício é append-only e idempotente.
8. Tokens são cifrados no backend e nunca retornados em API, logs, analytics ou mensagens de erro.

## Índices e constraints mínimos

- profiles(id) PK.
- workspaces(personal_owner_user_id) UNIQUE parcial para workspace_type = personal.
- workspace_members(workspace_id, user_id) UNIQUE; índices adicionais por user_id e workspace_id/status.
- hub_subscriptions(provider, provider_subscription_ref) UNIQUE; índices por workspace_id/hub_id/status.
- hub_entitlements(workspace_id, hub_id) UNIQUE.
- marketplace_connections(workspace_id, marketplace_key, external_account_ref) com constraint de unicidade adequada ao modelo de contas externas aprovado por conector.
- marketplace_connection_grants(connection_id, hub_id, capability_key) UNIQUE.
- private.integration_credentials(connection_id) PK/FK.
- hub_credit_wallets(workspace_id, hub_id) UNIQUE.
- usage_ledger(workspace_id, hub_id, idempotency_key) UNIQUE e índice por workspace_id/hub_id/created_at.
- audit_events(workspace_id, created_at DESC) e índice por resource_type/resource_id.

## Operações transacionais obrigatórias

- Provisionamento do workspace pessoal e membership owner em uma única transação idempotente.
- Atualização de subscription e entitlement após webhook validado, usando event ID único e transição de estado permitida.
- Consumo de créditos com lock da carteira, validação de saldo, inserção do ledger e atualização da carteira em uma transação.
- Desconexão do marketplace com revogação remota, remoção/rotação segura de credenciais e registro de auditoria.
- Provisionamento ou revogação de acesso nunca pode depender de uma sequência de chamadas independentes do browser.

## Retenção e exclusão — decisão pendente

- Tokens: apagar após desconexão/revogação confirmada; se revogação remota falhar, manter estado revocation_pending e reprocessar com prazo limitado.
- Dados de catálogo e histórico de operação: definir retenção por produto e obrigações de exportação antes de produção.
- Auditoria, faturamento e registros financeiros: definir prazos legais/contratuais após escolher jurisdição e provedor; não apagar automaticamente junto com o perfil.
- Solicitações de exclusão de conta devem revogar sessões e credenciais externas, executar política de retenção e preservar apenas registros que precisem permanecer por obrigação válida.
- Logs e ferramentas de observabilidade devem mascarar e minimizar PII.

## Implementação e testes

- As primeiras migrações live estão versionadas em supabase/migrations; ver docs/DATABASE_BOOTSTRAP.md.
- Criar futuras migrações somente após revisão do esquema e teste local.
- Ativar RLS em todas as tabelas de schemas expostos; configurar grants explicitamente.
- Manter private fora dos schemas expostos pelo Data API.
- Escrever teste pgTAP de grants e RLS para cada tabela exposta.
- Cobrir cenários positivos e negativos entre dois usuários, workspaces e hubs.
- Executar advisors de segurança/performance depois das migrações em ambiente de desenvolvimento.
- Ver também docs/RLS_POLICY_MATRIX.md, docs/SECURITY_THREAT_MODEL.md e docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md.


## Incremento versionado — catálogo Seller canônico

A fundação de catálogo está proposta no ADR-0009 e na migração de branch `20261217030000_create_seller_catalog_core.sql`. As tabelas são `marketplace_connections`, `seller_products`, `seller_marketplace_listings` e `seller_catalog_sync_events`. Produto canônico não contém preço/estoque; esses atributos variam por anúncio/conexão. As FKs compostas carregam `workspace_id` para garantir integridade cross-tenant.

O desenho não armazena tokens, secrets ou payloads OAuth; estes exigem schema privado e KMS/secret manager ainda pendentes. A migração não está aplicada no Supabase live. Ver ADR-0009 para constraints, estados, limites e decisões pendentes.


## Incremento versionado — entitlements e grants por capacidade (branch-only)

Migração proposta no branch: supabase/migrations/20261217070000_create_hub_entitlements_and_marketplace_grants.sql.

- private.hub_subscriptions mantém referências do provedor e ciclo de vida da assinatura fora dos schemas expostos pelo Data API.
- public.hub_entitlements mantém uma projeção efetiva por workspace + hub, com plan_key, origem, status e janela temporal; o Seller não implica Afiliado e vice-versa.
- Browser roles não recebem SELECT ou escrita direta em hub_entitlements. A função has_active_hub_entitlement valida auth.uid(), membership ativa e janela/status, retorna somente booleano e bloqueia a linha durante a transação.
- marketplace_connection_grants relaciona workspace, conexão, hub e capability_key exata. Conexão ativa não concede capacidade por si só.
- A função has_marketplace_connection_capability valida membership, entitlement do hub, conexão ativa e grant exato não revogado; retorna somente booleano.
- Service role mantém as projeções e grants sem DELETE/TRUNCATE. Os segredos OAuth não fazem parte dessas tabelas.
- O catálogo de planos, preços, créditos e limites ainda não foi definido; nenhum valor foi presumido nesta migration.

As migrations e os testes permanecem no branch/PR. Nada deste incremento foi aplicado ao Supabase live.


## Incremento versionado — carteira e ledger de créditos (branch-only)

Migração proposta: `supabase/migrations/20261217080000_create_hub_credit_wallets_and_usage_ledger.sql`.

- `public.hub_credit_wallets` mantém uma carteira por workspace + hub, com saldo disponível e reservado em unidades inteiras de crédito.
- `public.credit_reservations` registra a pré-autorização necessária antes de executar uma operação de IA ou serviço cobrado.
- `public.usage_ledger` registra concessão, reserva, captura e liberação; cada evento registra deltas e saldos resultantes e é protegido contra UPDATE, DELETE e TRUNCATE.
- `grant_hub_credits` é restrita a `service_role`, exige entitlement efetivo e faz concessão idempotente junto com a atualização da carteira e a inserção no ledger.
- `reserve_hub_credits` exige membership ativa, entitlement do hub e papel diferente de analyst; bloqueia a carteira e grava reserva + ledger na mesma transação.
- `settle_hub_credit_reservation` captura o consumo efetivo e devolve o saldo não utilizado, ou libera toda a reserva. A liquidação de uma reserva existente continua possível se o entitlement expirar/suspender após a reserva.
- Browser roles não têm SELECT ou escrita direta nas tabelas; saldos são consultados por RPC que valida a membership.
- Nenhum valor de plano, cota, preço, saldo inicial ou custo de geração foi fixado. Esses dados dependem do catálogo comercial aprovado.

As tabelas, funções e testes permanecem somente no branch/PR. Nada deste incremento foi aplicado ao Supabase live.


## Custo por operação — cálculo no banco

`public.hub_operation_credit_costs` mantém custo por hub + operation_key em catálogo confiável e vazio por padrão. A RPC recebe operação e quantidade; PostgreSQL consulta e bloqueia a linha de custo e calcula o total na transação. Sem custo configurado, a reserva é negada. Nenhum preço foi presumido.
