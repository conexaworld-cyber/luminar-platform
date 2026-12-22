# Open Design — Catálogo de Produtos (Luminar Seller)

**Status:** UI e camada server-side de catálogo implementadas no branch; testes pgTAP e CI local verdes. E2E autenticado real via Supabase local ainda pendente.

## Objetivo

Criar um ponto único para localizar e organizar produtos de uma operação Seller, sem presumir que marketplaces estão conectados ou que seus dados foram importados.

## Princípio de produto

Um catálogo claro, com origem de dados sempre identificada. O produto canônico Luminar é separado dos anúncios/listings específicos de cada marketplace.

## Experiência implementada

- Rota /seller/products integrada ao Luminar Core.
- Busca por nome/SKU, filtros por status/marketplace e estados vazios distintos.
- Listagem server-side com sessão autenticada, workspace selecionado e RLS.
- Detalhe do produto e anúncios por conexão, quando disponíveis.
- Cadastro e edição com validação Zod.
- Campos de produto: título, descrição, SKU, marca, GTIN/EAN, categoria, condição, status, peso em gramas e dimensões em milímetros.
- Campos logísticos agrupados para reduzir ruído visual.
- Exportação CSV e importação com prévia/lote atômico têm seus próprios contratos e release gates; consultar docs/DEVELOPMENT_STATUS.md e task.md antes de afirmar que estão liberadas.

## Modelo e segurança

- marketplace_connections: metadados da conexão; não contém tokens.
- seller_products: produto canônico por workspace.
- seller_marketplace_listings: anúncio por conexão e canal.
- seller_catalog_sync_events: histórico append-only.
- FKs compostas mantêm relacionamentos no mesmo workspace.
- SKU é único por workspace; ID externo de listing é único por conexão.
- RLS e grants são explícitos. O papel authenticated não recebe INSERT/UPDATE direto nas tabelas canônicas.
- Leituras usam a sessão SSR autenticada e RLS; não usar service_role para CRUD normal.
- Server Actions validam contratos e contexto de acesso.
- RPCs transacionais repetem a autorização no PostgreSQL: conta confirmada, documentos legais atuais aceitos, membership ativa no workspace selecionado, role gravável e entitlement Seller ativo.
- Workspace ID e cookie são seletores, nunca credenciais de autorização.
- Role analyst é somente leitura.
- Arquivamento é mudança de status para archived; não executar hard-delete do produto canônico.

## Estado dos testes

- Quality #50564507427 passou no commit funcional 242c86e: TypeScript, ESLint, unit, build, Chromium e Playwright E2E.
- Database Tests #50564507387 passou no mesmo commit: stack Supabase local isolada, rebuild de migrations e pgTAP.
- pgTAP cobre permissões, isolamento, criação/edição, bloqueios de autorização e arquivamento.
- Ainda falta o fluxo HTTP autenticado com sessão criada pelo Supabase local e Playwright exercitando as Server Actions reais.

## Próxima evolução

1. Criar fixtures locais com dois usuários confirmados, documentos legais de teste publicados/aceitos, memberships e entitlement Seller.
2. Provar login/sessão pelo Supabase Auth local; proibir URL/ref hospedada no teste.
3. Testar listagem, detalhe, criação, edição e arquivamento pela aplicação.
4. Cobrir usuário não autenticado/não confirmado, legal ausente, membership ausente/suspensa, analyst, entitlement ausente/suspenso, SKU duplicado, input inválido e cross-workspace.
5. Depois, avançar para conectores oficiais, importação/sincronização idempotente e testes de contrato por marketplace.

## Limites

- Não criar produtos fictícios ou métricas simuladas.
- Não afirmar conexão ativa sem OAuth e API oficial confirmados.
- Não armazenar credenciais marketplace até KMS/secret manager estar definido.
- Não aplicar migrations branch-only no Supabase hospedado durante o gate local.
- Não ativar Auth, legal consent, conector ou operação comercial sem seus critérios de liberação.
- Não fazer merge/deploy sem autorização.

## Critérios de aceite

- [x] Catálogo tem rota própria e navegação contextual.
- [x] Busca, filtros, estados vazios e responsividade cobertos.
- [x] Modelo canônico, RLS/grants e RPCs transacionais versionados.
- [x] CRUD server-side e autorização transacional implementados.
- [x] Rebuild local e pgTAP verdes na CI.
- [ ] CRUD autenticado ponta a ponta via Supabase local e Playwright.
- [ ] Conectores oficiais e sincronização com testes de contrato.
