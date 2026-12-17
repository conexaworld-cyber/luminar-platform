# Plano ECC — Catálogo de Produtos do Seller

## Descoberta

A primeira tela de Catálogo Seller já oferece busca e filtros, mas o repositório ainda não tinha persistência de produtos nem conectores ativos. Um produto canônico pode originar anúncios em múltiplas contas e marketplaces; por isso, dados compartilhados do produto precisam ficar separados dos atributos comerciais de cada anúncio.

O baseline de identidade possui profiles, workspaces e workspace_members. O provisionamento inicial cria workspace pessoal; a autorização agora admite múltiplas memberships ativas e exige seleção explícita do workspace operacional.

## Entregue na camada de experiência

- Integrar a rota de Garimpo Shopee ao shell compartilhado do Afiliado.
- Corrigir o estado ativo da navegação por seção/rota, desktop e mobile.
- Criar a rota /seller/products.
- Criar busca por nome/SKU, filtro por marketplace, filtro por status e limpeza dos filtros.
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
- A autorização transacional exige conta confirmada, membership ativa no workspace selecionado, papel com permissão de escrita e aceite das versões legais atuais.
- O workspace selecionado fica em cookie HttpOnly e é sempre revalidado contra a membership do usuário; o cookie não é credencial de autorização.
- RPCs com workspace explícito repetem os checks no PostgreSQL e bloqueiam a conta, membership selecionada e versões legais durante a transação.
- Testes pgTAP cobrem grants das RPCs, helper interno, criação/edição, spoofing de tenant, edição cross-workspace, analyst read-only, conta não confirmada, aceite legal ausente, membership suspensa, múltiplas memberships, workspace sem membership e troca de workspace sem autorização.
- A UI Seller está conectada às Server Actions, mas permanece sujeita às feature flags e ao gate legal/auth.

A aprovação de CI no commit `f6ac302` confirmou reconstrução integral das migrations e execução da suíte PostgreSQL, além de TypeScript, ESLint, unit tests, build e E2E.

## Fora do escopo desta etapa

- Conectar contas ou armazenar credenciais de marketplace.
- Criar Server Actions/rotas de CRUD ou permitir escrita direta do browser.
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

## Próximos gates técnicos

- Corrigir os delimitadores dollar-quoted dos testes de workspace e CRUD, executar novamente a reconstrução integral e obter pgTAP verde com Supabase CLI 3.6.0 fixada.
- Revisar e aprovar a migração antes de aplicá-la em ambiente de desenvolvimento.
- Implementar autorização server-side por sessão, membership, entitlement Seller e conexão.
- Selecionar KMS/secret manager e definir schema privado para credenciais OAuth.
- Validar escopos, APIs e regras oficiais de cada marketplace.
- Implementar importação/upsert idempotente, atualização de estoque/preço e sincronização por worker.
- Adicionar testes de contrato por conector antes de ativar cada marketplace.

## Seleção de workspace — implementação no branch, aguardando pgTAP verde

- Server Action lista os workspaces em que o usuário possui membership ativa.
- A UI apresenta seletor quando há mais de um workspace e exige escolha explícita.
- A seleção é persistida em cookie HttpOnly/SameSite; toda operação server-side revalida a associação.
- A policy de leitura de metadados permite consultar apenas workspaces com membership ativa, usando predicado interno sem recursão RLS.
- As novas RPCs `create_seller_product(uuid,jsonb)` e `update_seller_product(uuid,uuid,jsonb)` fazem autorização atômica no banco.
- A policy de metadados e a migration de seleção de workspace passam na reconstrução local; os testes pgTAP ainda precisam de uma execução verde após corrigir os delimitadores SQL no HEAD `44fd0e3`.
