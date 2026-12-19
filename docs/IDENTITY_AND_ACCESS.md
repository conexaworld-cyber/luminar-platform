# Identity, Workspaces and Access Model

Status: identity/workspace baseline is deployed; hub subscriptions, effective entitlements and marketplace grants are implemented in a branch-only migration and are not applied to the hosted project.

## Goals
- One Luminar identity per person.
- Seller and Affiliate are independent product areas that can be used separately or together.
- Each hub has independent entitlement, subscription, usage allowance and credit balance.
- Workspace boundaries support individual use now and team access later.
- Marketplace authorization is scoped to a workspace, marketplace, hub and exact capability.
- Authorization is enforced server-side and by PostgreSQL RLS; hiding UI is never access control.

## Core concepts

### User identity
Supabase Auth owns credentials, email verification and sessions. The application references the immutable Auth user UUID as the identity key. Profile data is application data, not an authorization source.

Never authorize from user-editable profile metadata or client-supplied role/hub values. The email remains in Auth as the canonical login address.

### Workspace
A workspace is the tenant boundary for business data. On first verified onboarding, one personal workspace is provisioned automatically for the user. The schema supports multiple workspaces and future team membership without creating separate accounts.

The first release creates only personal workspaces. Team workspaces, invitations and role management are deferred.

### Membership
workspace_members links user_id to workspace_id, with constrained roles owner, admin, analyst or member and a lifecycle status. A user may belong to multiple workspaces later.

The initial personal workspace has one active owner membership. Browser clients cannot freely create memberships, promote themselves or transfer ownership.

### Hub preference, entitlement and subscription
The onboarding choice seller, affiliate or both is a starting preference only. It is not a subscription and grants no paid access.

Represent Seller and Affiliate as distinct product identifiers. Each hub has its own subscription and effective entitlement. A user may subscribe to one or both. Access to one hub never implies access to the other.

Subscription and entitlement state is trusted backend data. Provider webhooks are signature-verified, deduplicated and processed idempotently.

### Usage and credits
Each hub has its own wallet/allowance and immutable ledger scoped to workspace + hub. Do not share balances across Seller and Affiliate by default. Ledger writes and balance changes are transactional and idempotent. Never trust a balance supplied by the browser.

### Marketplace connections
A connection is owned by a workspace and explicitly records marketplace, external account, connection status and authorization timestamps. Separate grants record hub and capability scope.

Do not assume a marketplace connection grants every capability or grants access to both hubs. Connector capabilities differ by platform.

OAuth access/refresh tokens and API secrets never appear in ordinary application columns or Data API responses. The credential storage decision is recorded in docs/ADR-0003-MARKETPLACE-CREDENTIALS.md.

## Authorization rules
1. Resolve the authenticated user from a verified server-side session.
2. Resolve active workspace membership on the server for every protected operation.
3. Check the required hub entitlement independently for every hub operation.
4. Check marketplace connection status and exact capability before calling a connector.
5. Enforce tenant isolation in RLS on every exposed tenant table.
6. Use explicit TO authenticated policies plus ownership/membership predicates; authentication alone is not authorization.
7. For UPDATE policies, use both USING and WITH CHECK to prevent reassignment across tenants.
8. Keep secret keys and privileged operations server-side.
9. Treat webhook events and background jobs as untrusted until signature/context/idempotency validation succeeds.
10. Record security-sensitive changes in an audit trail without logging tokens or other secrets.

## Logical entities
See docs/DATA_MODEL.md for the ERD, constraints, indexes, table boundaries and transactional operations:
- profiles
- workspaces
- workspace_members
- private.hub_subscriptions
- workspace_hub_entitlements
- marketplace_connections
- marketplace_connection_grants
- private.integration_credentials
- workspace_hub_credit_accounts
- workspace_hub_credit_reservations
- workspace_hub_credit_ledger
- workspace_hub_action_prices
- audit_events

## Implementation gate
- Data classification, ERD and data retention reviewed.
- Credential envelope-encryption design recorded; concrete KMS/secret manager still needs selection.
- RLS policies specified per table and operation, including cross-workspace negative tests.
- Hub entitlement checks tested for Seller-only, Affiliate-only, both and neither.
- Credit ledger idempotency and concurrency strategy documented.
- Auth UX states designed for desktop and mobile.
- A new Supabase project must be created separately; do not connect the legacy project.

## Out of scope for this phase
- Creating/modifying a Supabase project or applying SQL.
- Enabling OAuth providers or marketplace API credentials.
- Payment processing, team invitations and role-management screens.
- Reusing the legacy project's database, Auth users, secrets or storage.


## Effective entitlements and connection capabilities (branch-only)

A escolha de hub no onboarding é uma preferência de navegação e nunca concede acesso comercial. Cada workspace recebe entitlements independentes para Seller e Affiliate. A projeção effective access é mantida por um backend confiável e validada por status e janela temporal; a referência da assinatura fica no schema private, não exposto pelo Data API.

Uma operação de marketplace exige, simultaneamente, membership ativa, entitlement vigente do hub, conexão ativa no mesmo workspace e grant explícito para a capability exata. Um grant de Seller não pode ser usado no Affiliate, nem uma capability pode ser inferida de uma conexão ativa. O papel analyst permanece somente leitura para operações server-side.

As funções SQL retornam apenas booleanos e validam o usuário com auth.uid(). O browser não pode criar ou alterar entitlements; a leitura de metadados seguros da projeção canônica é limitada por RLS à membership ativa. Referências de assinatura permanecem em private.hub_subscriptions, sem USAGE ou grants diretos para anon, authenticated ou service_role; quando o billing for integrado, operações usarão RPCs server-only estreitas. Webhooks de billing, deduplicação de eventos e catálogo comercial continuam pendentes; nenhuma integração ou processamento externo foi ativado.


## Carteira e ledger de créditos (branch-only)

Cada workspace possui uma carteira independente por hub Seller/Affiliate. O saldo é inteiro e separado em disponível e reservado. Uma operação paga primeiro reserva o máximo configurado; ao terminar, o backend captura o custo efetivo e libera o excedente, ou libera toda a reserva se a operação falhar. A concessão de créditos é operação confiável e idempotente; a aplicação nunca aceita saldo, custo ou workspace enviados pelo browser como autoridade.

A autorização de reserva requer membership ativa, entitlement vigente do hub e papel com permissão de escrita. Uma reserva já criada pode ser liquidada mesmo se o entitlement expirar durante o processamento. O ledger é append-only e não expõe leitura/escrita direta pelo browser; a consulta de saldo é uma RPC restrita por membership.

Nenhum catálogo de planos, preço, cota, saldo inicial, custo de geração ou provedor de cobrança foi definido nesta etapa. Esses dados ficam pendentes de decisão comercial.


## Custo por operação — cálculo no banco

`public.hub_operation_credit_costs` mantém custo por hub + operation_key em catálogo confiável e vazio por padrão. A RPC recebe operação e quantidade; PostgreSQL consulta e bloqueia a linha de custo e calcula o total na transação. Sem custo configurado, a reserva é negada. Nenhum preço foi presumido.


## Segurança da liquidação de créditos

A captura do consumo efetivo ou a liberação de uma reserva é restrita ao `service_role` (worker confiável). Usuários autenticados não podem escolher o débito final nem liberar seus próprios créditos por uma chamada RPC. A liquidação será conectada ao worker de geração quando o pipeline e as credenciais server-side estiverem configurados.
