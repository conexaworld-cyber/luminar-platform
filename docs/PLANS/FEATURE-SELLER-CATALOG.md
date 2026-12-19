# Plano ECC — Catálogo de Produtos do Seller

## Descoberta

A tela de Catálogo Seller oferece busca e filtros por status; a persistência central de produtos foi implementada, enquanto os conectores de marketplace continuam inativos. Um produto canônico pode originar anúncios em múltiplas contas e marketplaces; por isso, dados compartilhados do produto precisam ficar separados dos atributos comerciais de cada anúncio.

O baseline de identidade possui profiles, workspaces e workspace_members. O provisionamento inicial cria workspace pessoal; a autorização agora admite múltiplas memberships ativas e exige seleção explícita do workspace operacional.

## Entregue na camada de experiência

- Integrar a rota de Garimpo Shopee ao shell compartilhado do Afiliado.
- Corrigir o estado ativo da navegação por seção/rota, desktop e mobile.
- Criar a rota /seller/products.
- Criar busca por nome/SKU, filtro por status e limpeza dos filtros.
- Separar o estado de catálogo vazio do estado de filtros sem correspondência.
- Não simular produtos ou conexões.
- Cobrir navegação, filtros e responsividade com testes unitários e E2E.

## Entregue no branch — fundação de dados

Migração proposta: supabase/migrations/20261217030000_create_seller_catalog_core.sql.

- marketplace_connections: metadados da conta externa; não contém segredos nem tokens.
- seller_products: produto canônico por workspace, com SKU, GTIN, marca, categoria, condição e dimensões.
- seller_marketplace_listings: anúncio/oferta por conexão, com preço, moeda, quantidade, status e IDs externos.
- seller_catalog_sync_events: histórico append-only de importação/sincronização com chave idempotente, campos alterados e resumo sanitizado.
- FKs compostas incluem workspace_id para impedir relacionamentos entre tenants.
- SKU único por workspace; ID de anúncio externo único por conexão; idempotency key única por conexão.
- RLS exige membership ativa; authenticated possui SELECT somente; service_role recebe escrita restrita e deve permanecer server-only.
- Triggers rejeitam UPDATE, DELETE e TRUNCATE no histórico de sincronização.
- Contratos Zod em src/lib/seller-catalog-contracts.ts validam produto, marketplace, preço/moeda e estoque.
- Testes unitários de contrato e teste pgTAP com 57 assertions foram versionados.

A migração e as quatro tabelas permanecem somente no branch/PR. Nada foi aplicado ao Supabase live.

## Entregue no branch — CRUD server-side e autorização

- Server Actions `listSellerProducts`, `createSellerProduct` e `updateSellerProduct` com contratos Zod e respostas sem detalhes internos.
- A consulta de catálogo usa o cliente SSR autenticado e permanece sujeita ao RLS do PostgreSQL; não utiliza `service_role` para leitura.
- Escritas usam RPCs `SECURITY DEFINER` restritas ao papel `authenticated`, com `search_path` vazio e whitelist de campos.
- A identidade, o workspace e o criador são derivados no banco a partir de `auth.uid()`; o cliente não pode enviar `workspace_id`.
- A autorização transacional exige conta confirmada, membership ativa no workspace selecionado, papel com permissão de escrita, aceite das versões legais atuais e entitlement Seller efetivo.
- O workspace selecionado fica em cookie HttpOnly e é sempre revalidado contra a membership do usuário; o cookie não é credencial de autorização.
- RPCs com workspace explícito repetem os checks no PostgreSQL e bloqueiam a conta, membership selecionada e versões legais durante a transação.
- Testes pgTAP cobrem grants das RPCs, helper interno, criação/edição, spoofing de tenant, edição cross-workspace, analyst read-only, conta não confirmada, aceite legal ausente, membership suspensa, múltiplas memberships, workspace sem membership e troca de workspace sem autorização.
- A UI Seller está conectada às Server Actions, mas permanece sujeita às feature flags e ao gate legal/auth.

A aprovação de CI no commit `f6ac302` confirmou reconstrução integral das migrations e execução da suíte PostgreSQL, além de TypeScript, ESLint, unit tests, build e E2E.

## Fora do escopo desta etapa

- Conectar contas ou armazenar credenciais de marketplace.
- Importar, publicar, atualizar ou excluir anúncios reais.
- Persistir tokens, respostas brutas de provedores ou headers de autorização.
- Declarar qualquer integração ativa sem OAuth e API oficial confirmados.
- Criar imagens, variantes, taxonomias ou histórico completo de snapshots.
- Ativar Auth, alterar o Supabase live ou realizar deploy.

## Critérios de validação

1. TypeScript, ESLint, unit tests e build sem erros.
2. Testes unitários cobrem contratos válidos, normalização e entradas inválidas.
3. pgTAP cobre grants, RLS, isolamento entre usuários, integridade cross-workspace, idempotência e append-only.
4. E2E existente mantém navegação do workspace, catálogo vazio, filtros e responsividade.
5. Catálogo não apresenta dados fictícios ou conexão ativa inexistente.

## Entitlements e grants por capacidade — implementados no branch

- private.hub_subscriptions guarda fatos e referências do provedor fora do Data API.
- workspace_hub_entitlements mantém a projeção efetiva independente por workspace + hub, com status e janela temporal; a PR não cria uma segunda tabela.
- A autorização Seller, inclusive nas RPCs legadas e explícitas, exige entitlement Seller válido dentro da mesma transação da gravação.
- marketplace_connection_grants exige workspace, conexão, hub e capability exata; conexão ativa não implica autorização.
- authorizeMarketplaceCapability valida contrato, entitlement e grant no servidor; papel analyst não pode executar operação de escrita.
- pgTAP inclui 32 assertions de entitlements/grants e a suíte de writes Seller foi ampliada para testar revogação de entitlement.
- Não foram definidos planos, preços, créditos ou limites; nenhum provedor de cobrança, webhook ou conector foi ativado.

## Próximos gates técnicos

- Revisar e aprovar as migrations e a política de retenção antes de qualquer aplicação em ambiente remoto.
- Selecionar KMS/secret manager e definir schema privado para credenciais OAuth.
- Escolher provedor de billing e implementar webhook assinado, deduplicação e reconciliação transacional subscription → entitlement.
- Definir catálogo de planos, limites e créditos depois de aprovação de produto.
- Validar escopos, APIs e regras oficiais de cada marketplace.
- Implementar importação/upsert idempotente, atualização de estoque/preço e sincronização por worker.
- Adicionar testes de contrato por conector antes de ativar cada marketplace.

## Seleção global de workspace — implementada no branch

- Centralizar o contexto de workspace no shell compartilhado por Seller e Afiliado, incluindo Garimpo Shopee.
- Mostrar o seletor somente quando houver memberships ativas e a autenticação estiver habilitada; em ambiente de prévia sem Auth, a interface não inventa workspaces.
- Persistir a seleção em cookie HttpOnly, SameSite e Secure em produção, com nome global `luminar_workspace`; aceitar temporariamente o cookie Seller legado para compatibilidade.
- A Server Action valida o workspace contra a lista atual de memberships ativas antes de gravar o cookie. O browser nunca se torna autoridade de autorização.
- O catálogo Seller lê a seleção global e repete os checks de sessão e membership no servidor; as RPCs continuam repetindo a autorização no PostgreSQL dentro da transação.
- O estado de seleção deixa de ser duplicado dentro da página de Produtos.
- A seleção global está integrada ao shell compartilhado; a Server Action valida membership ativa antes de persistir o cookie HttpOnly. O catálogo é remontado ao trocar workspace.
- A seleção não concede entitlement; cada hub consulta seu próprio acesso efetivo.
