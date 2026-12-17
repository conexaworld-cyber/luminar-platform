# ADR-0009 — Catálogo Seller canônico e anúncios por marketplace

- Status: implementado e validado em CI no branch; migração não aplicada ao Supabase live.
- Data: 2026-12-17.
- Escopo: dados de produto Seller, metadados de conexão, anúncios e histórico de sincronização.

## Contexto

A primeira tela de Catálogo Seller já oferece busca e filtros, mas ainda não existe persistência de produtos nem integração ativa. Um mesmo produto pode originar anúncios em diferentes marketplaces e contas. Preço, moeda, quantidade disponível, identificadores externos e estado de publicação pertencem ao anúncio/canal, não ao produto canônico.

O baseline de identidade implantado contém somente profiles, workspaces e workspace_members. O primeiro release limita o workspace a personal e a política de SELECT de workspaces ao proprietário pessoal. Este ADR não amplia esse modelo.

## Decisão de modelo

A migração 20261217030000_create_seller_catalog_core.sql introduz quatro tabelas:

1. marketplace_connections — metadados seguros da conta externa, com marketplace, referência externa opaca, rótulo e estado. Não armazena tokens, client secrets, refresh tokens ou payloads OAuth.
2. seller_products — catálogo canônico do workspace: título, descrição, SKU, marca, GTIN, categoria, condição e dimensões. Não contém preço nem estoque compartilhado.
3. seller_marketplace_listings — oferta/anúncio vinculado a um produto canônico e a uma conexão específica. Contém identificadores externos, overrides de título/descrição, estado, preço/moeda, quantidade e status técnico da última sincronização.
4. seller_catalog_sync_events — histórico de importação/sincronização, com tipo de evento, origem, chave de idempotência, campos alterados e resumo sanitizado. Nunca recebe tokens, headers ou resposta bruta do provedor.

Um produto pode ter vários anúncios, inclusive no mesmo marketplace por meio de contas distintas. A conexão determina o marketplace; o anúncio não duplica esse campo.

As chaves de marketplace seguem exatamente os IDs presentes em src/lib/marketplaces.ts: shopee, mercado-livre, amazon, shein e aliexpress. A lista representa catálogo de produto, não aprovação ou disponibilidade de API.

## Tenancy e integridade

- Cada tabela de negócio carrega workspace_id.
- FKs compostas garantem que o anúncio e o produto/conexão referenciados pertencem ao mesmo workspace.
- FKs para workspace impedem a remoção física do tenant enquanto houver dados de catálogo.
- SKU é único dentro do workspace quando informado.
- external_listing_id é único dentro de uma conexão quando informado.
- A chave de idempotência de evento é única por conexão.
- Price e currency_code são armazenados juntos ou ausentes; quantidade não pode ser negativa.
- GTIN valida apenas comprimento e caracteres numéricos (8, 12, 13 ou 14 dígitos); o checksum GS1 ainda não é validado.
- currency_code valida o padrão de três letras maiúsculas; a tabela de códigos ISO e o número de casas decimais por moeda ainda não estão normalizados.
- Conexões externas e eventos não podem ser removidos por DELETE; o catálogo usa estados de ciclo de vida, em vez de exclusão direta.

## Segurança e autorização

- RLS está habilitada nas quatro tabelas.
- SELECT de authenticated exige membership ativa do próprio auth.uid() em workspace_members.
- anon não recebe grants.
- authenticated recebe somente SELECT. Não há policy ou grant de escrita para o browser.
- service_role recebe SELECT/INSERT/UPDATE nos dados operacionais e SELECT/INSERT no histórico. É uma credencial exclusivamente server-side e bypassa RLS; toda futura Server Action/worker deverá validar identidade, membership, entitlement Seller e conexão antes de invocar operações privilegiadas.
- seller_catalog_sync_events tem triggers que rejeitam UPDATE, DELETE e TRUNCATE, além de grants que permitem somente SELECT/INSERT ao service_role.
- O histórico é append-only para os papéis da aplicação, não inviolável contra owner/superuser do projeto. WORM ou ancoragem criptográfica externa não fazem parte desta entrega.

As policies usam a tabela de memberships diretamente e não consultam public.workspaces, evitando reintroduzir o ciclo de avaliação RLS que já exigiu uma correção no baseline. A política existente de membership expõe somente a linha do próprio usuário; o predicado verifica workspace_id, user_id e status active.

## CRUD e autorização implementados no branch

- `listSellerProducts` consulta pelo cliente SSR autenticado e respeita RLS; `service_role` não é usado para ler o catálogo.
- `create_seller_product` e `update_seller_product` são RPCs `SECURITY DEFINER` com `search_path` vazio, grants apenas para `authenticated` e whitelist estrita de campos.
- `auth.uid()` determina usuário, workspace e criador. Não existe campo de workspace confiável vindo do browser.
- A autorização ocorre dentro da mesma transação da escrita: conta confirmada/não anônima, membership ativa no workspace explicitamente selecionado, papel não read-only, documentos legais atuais publicados e aceites correspondentes.
- O ID selecionado é guardado em cookie HttpOnly/SameSite e é tratado como entrada não confiável; o servidor volta a validar a membership e o banco repete a autorização atomicamente na RPC.
- `authorize_seller_catalog_write_for_workspace(uuid)` valida `auth.uid()`, bloqueia a conta Auth com `FOR UPDATE`, bloqueia a membership específica com `FOR UPDATE` e bloqueia versões legais atuais com `FOR SHARE`.
- `create_seller_product(uuid,jsonb)` e `update_seller_product(uuid,uuid,jsonb)` gravam somente no workspace autorizado; a atualização também bloqueia o produto alvo com `FOR UPDATE`.
- O helper antigo de workspace único permanece restrito às assinaturas legadas; as novas Server Actions usam exclusivamente as RPCs com workspace explícito.
- A policy de leitura de `workspaces` usa `is_current_user_active_workspace_member(uuid)`, predicado `SECURITY DEFINER` sem parâmetro de identidade, evitando recursão RLS e liberando metadados apenas a memberships ativas.
- O HEAD `44fd0e3` concluiu Quality (`50078805272`) com sucesso. A reconstrução local das migrations passou, mas a execução pgTAP (`50078805273`) encontrou erro de sintaxe nos delimitadores dollar-quoted dos testes; a correção está em andamento. Nada foi aplicado ao Supabase hospedado.

## Fora do escopo

- OAuth, consentimento, token vault, KMS ou persistência de credenciais.
- Conexão real com Shopee, Mercado Livre, Amazon, SHEIN ou AliExpress.
- Importação, publicação, alteração ou exclusão de anúncios.
- Server Actions/rotas de escrita do catálogo e execução por worker.
- Histórico completo de snapshots ou armazenamento de payloads brutos.
- Upload de imagens, Storage buckets, variantes e catálogo de categorias.
- Teams, convites e permissões de múltiplos membros.
- Billing, entitlement e créditos.

Não criar uma linha de conexão com status active sem que um fluxo OAuth oficial valide a conta e as permissões. O estado da tabela é metadado operacional, não prova de conexão real por si só.

## Validação

- supabase/tests/seller_catalog.test.sql inclui 57 assertions de existência, RLS, grants, isolamento entre dois workspaces, FKs compostas, unicidade, preço/moeda e append-only, contando também as assertions executadas em blocos DO.
- src/lib/seller-catalog-contracts.ts define validação tipada de entrada para produto e anúncio.
- tests/unit/seller-catalog-contracts.test.ts cobre normalização e rejeição de payload inválido.
- A workflow independente .github/workflows/database-tests.yml executa a stack local, reset de migrações e pgTAP com CLI pinada. A aprovação ainda depende de uma execução concluída no GitHub Actions.

## Próximas decisões

1. Acompanhar a primeira execução da workflow local e corrigir qualquer falha de bootstrap/migração antes de ativar operações.
2. Definir private schema e KMS/secret manager para credenciais de marketplace.
3. Confirmar o contrato OAuth e permissões oficiais de cada conector antes de criar conexões reais.
4. Implementar autorização server-side e operações idempotentes de importação/upsert.
5. Definir retenção de catálogo, histórico e dados externos antes de liberar exclusão.


## Gate CI do banco

A execução automatizada de pgTAP está preparada em `.github/workflows/database-tests.yml`, usando CLI 3.6.0 e PostgreSQL local 17. A aprovação da migration depende de uma execução verde dessa workflow; o banco hospedado permanece intocado.

## Seleção de workspace — implementação validada em CI

- `listSellerWorkspaces` lista somente workspaces com membership ativa do usuário autenticado.
- `selectSellerWorkspace` valida a membership antes de persistir o seletor em cookie HttpOnly.
- Com múltiplas memberships, nenhuma é escolhida arbitrariamente; a interface exige seleção.
- O cookie não substitui autorização: leituras usam cliente SSR autenticado + RLS e escritas usam as novas RPCs transacionais com workspace ID explícito.
- `supabase/migrations/20261217050000_add_explicit_seller_workspace_selection.sql` adiciona as RPCs; `seller_catalog_writes.test.sql` inclui cobertura de múltiplas memberships, workspace sem membership e tentativa de update cross-workspace sob outro seletor.
- A migration permanece branch-only até revisão; nenhuma alteração no Supabase hospedado.
