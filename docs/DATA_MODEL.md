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
  WORKSPACES ||--o{ WORKSPACE_HUB_ENTITLEMENTS : receives
  WORKSPACE_HUB_ENTITLEMENTS ||--o{ HUB_SUBSCRIPTIONS : bills
  WORKSPACES ||--o{ MARKETPLACE_CONNECTIONS : owns
  MARKETPLACE_CONNECTIONS ||--o{ CONNECTION_GRANTS : grants
  MARKETPLACE_CONNECTIONS ||--o| INTEGRATION_CREDENTIALS : secures
  WORKSPACE_HUB_ENTITLEMENTS ||--o| WORKSPACE_HUB_CREDIT_ACCOUNTS : owns
  WORKSPACE_HUB_ENTITLEMENTS ||--o{ WORKSPACE_HUB_CREDIT_RESERVATIONS : reserves
  WORKSPACE_HUB_ENTITLEMENTS ||--o{ WORKSPACE_HUB_CREDIT_LEDGER : records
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

### private.hub_subscriptions

- Uma linha por assinatura externa, associada a workspace_id + hub_id.
- provider, provider_customer_ref e provider_subscription_ref; provider_subscription_ref é único dentro do provedor.
- Status de ciclo de vida: incomplete, trialing, active, past_due, canceled ou expired.
- A tabela fica no schema private, com RLS e sem USAGE ou grants diretos para anon, authenticated ou service_role. O ciclo de vida será conectado por RPCs estreitas SECURITY DEFINER quando o billing for integrado.
- A FK composta exige que workspace_id + hub_id correspondam a uma linha existente em workspace_hub_entitlements. Referências e fatos do provedor não são expostos pelo Data API.

### workspace_hub_entitlements

- Projeção canônica do acesso efetivo, independente para cada workspace + hub; não é a intenção enviada pelo browser.
- A chave é (workspace_id, hub_key); hub_key limitado a seller ou affiliate.
- Campos atuais: plan_code, status, starts_at, ends_at e timestamps.
- Estados: inactive, active, suspended ou expired. O helper has_active_hub_entitlement exige status active e janela vigente.
- O Seller nunca implica acesso Afiliado, e vice-versa. A autenticação do hub não é concedida pela simples existência do workspace.
- Membros ativos podem consultar metadados seguros sob RLS; escrita é reservada ao backend confiável.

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

### workspace_hub_credit_accounts, reservations, ledger e action prices

- Uma conta de créditos por workspace_id + hub_key. balance_credits é o total contabilizado; reserved_credits indica o que está retido. Disponível = balance_credits - reserved_credits.
- workspace_hub_action_prices mantém o custo confiável por hub + action_key; é um catálogo server-owned e começa sem preços ativos.
- workspace_hub_credit_reservations registra reservas idempotentes com status reserved, captured ou released.
- workspace_hub_credit_ledger é append-only e registra grant, adjustment, reserve, capture e release com chave de idempotência.
- A RPC reserve_hub_action_credits consulta o preço ativo no banco e reserva atomicamente; o cliente não envia custo, quantidade, saldo ou workspace como autoridade.
- A liquidação usa settle_hub_action_credit_reservation, restrita ao service_role. Captura ou liberação atualiza conta, reserva e ledger na mesma transação.
- A consulta de conta é filtrada por workspace e hub e protegida pela RLS de membership; preços e operações privilegiadas não são acessíveis diretamente pelo browser.
- Seller e Afiliado mantêm carteiras independentes. Nenhum saldo inicial ou preço comercial é concedido por estas migrations.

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
- private.hub_subscriptions(provider, provider_subscription_ref) UNIQUE; FK composta para workspace_hub_entitlements(workspace_id, hub_key).
- workspace_hub_entitlements(workspace_id, hub_key) PK.
- marketplace_connections(workspace_id, marketplace_key, external_account_ref) com constraint de unicidade adequada ao modelo de contas externas aprovado por conector.
- marketplace_connection_grants(connection_id, hub_id, capability_key) UNIQUE.
- private.integration_credentials(connection_id) PK/FK.
- workspace_hub_credit_accounts(workspace_id, hub_key) PK.
- workspace_hub_credit_reservations(workspace_id, hub_key, idempotency_key) UNIQUE.
- workspace_hub_credit_ledger(workspace_id, hub_key, idempotency_key) UNIQUE; workspace_hub_action_prices(hub_key, action_key, version) PK.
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

Migração proposta no branch: supabase/migrations/20261219160000_add_marketplace_connection_capability_grants.sql.

- private.hub_subscriptions mantém referências do provedor e ciclo de vida da assinatura fora dos schemas expostos pelo Data API.
- workspace_hub_entitlements é a projeção efetiva já existente por workspace + hub, com plan_code, status e janela temporal; a migration não cria uma segunda tabela de entitlement.
- A função has_active_hub_entitlement consulta workspace_hub_entitlements e valida auth.uid(), membership ativa, status e janela; retorna somente booleano e bloqueia as linhas relevantes durante a transação. Metadados seguros continuam sujeitos à RLS existente.
- marketplace_connection_grants relaciona workspace, conexão, hub e capability_key exata. Conexão ativa não concede capacidade por si só.
- A função has_marketplace_connection_capability valida membership, entitlement do hub, conexão ativa e grant exato não revogado; retorna somente booleano.
- Service role mantém as projeções e grants sem DELETE/TRUNCATE. Os segredos OAuth não fazem parte dessas tabelas.
- O catálogo de planos, preços, créditos e limites ainda não foi definido; nenhum valor foi presumido nesta migration.

As migrations e os testes permanecem no branch/PR. Nada deste incremento foi aplicado ao Supabase live.


## Carteira e ledger de créditos — reutilização da estrutura existente

Não é criada uma segunda carteira nem um segundo ledger. A implementação reutiliza:

- workspace_hub_credit_accounts para saldo e reservas por workspace + hub;
- workspace_hub_credit_reservations para o ciclo de vida idempotente da reserva;
- workspace_hub_credit_ledger como trilha append-only;
- workspace_hub_action_prices como catálogo de custo por ação, vazio por padrão.
- reserve_hub_action_credits calcula o custo no banco; settle_hub_action_credit_reservation é restrita ao service_role.

O helper TypeScript desta PR usa apenas essas RPCs e tabelas já existentes. Nenhum preço, plano, cota ou saldo inicial é adicionado.

## Custo por operação — cálculo no banco

`public.workspace_hub_action_prices` mantém custo por hub + action_key, versionado e vazio por padrão. A RPC recebe a ação e a chave de idempotência; PostgreSQL consulta o preço ativo, bloqueia a linha e calcula o custo por uso na transação. Sem preço ativo configurado, a reserva é negada. Nenhum preço foi presumido.
