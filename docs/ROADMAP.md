# Roadmap de implantação

## Fase 1 — Fundação técnica

- [x] Criar repositório independente.
- [x] Registrar visão, princípios e stack.
- [x] Estruturar Next.js, React, TypeScript, Tailwind e testes.
- [x] Validar TypeScript, ESLint, testes unitários e build no CI.

## Fase 2 — Produto e experiência

- [x] Estruturar entrada para Seller e Afiliado.
- [x] Definir jornadas de cadastro, login, recuperação, confirmação e onboarding.
- [x] Projetar e implementar prévias interativas dos fluxos.
- [x] Validar responsividade desktop/mobile com Playwright e capturas.
- [x] Definir arquitetura de informação e estados do Garimpo Shopee.
- [x] Definir direção visual própria da Luminar e implementar a primeira tela responsiva do Garimpo.
- [x] Criar navegação contextual do hub Afiliado para o Garimpo Shopee.
- [x] Criar shell compartilhado para Seller e Afiliado, com alternância de hub e navegação responsiva.
- [x] Definir estados explícitos de prévia, conexão e módulos em desenvolvimento, sem métricas fictícias.
- [x] Integrar a rota do Garimpo Shopee ao shell compartilhado do Afiliado.
- [x] Indicar a seção ativa na navegação desktop e mobile.
- [x] Criar a primeira versão do Catálogo de Produtos do Seller com busca, filtros e estados vazios.
- [x] Criar consulta server-side de detalhes do produto, escopada ao workspace selecionado e protegida pelo RLS da sessão autenticada.
- [x] Exibir dados canônicos e anúncios por marketplace na rota `/seller/products/[productId]`, incluindo estado da conexão, preço/moeda, quantidade e última sincronização quando disponíveis.
- [x] Exportar o catálogo Seller em CSV pt-BR com paginação server-side, isolamento por workspace, proteção contra fórmulas de planilha e limite explícito de volume.
- [x] Aplicar busca por nome/SKU e filtro de status diretamente na consulta server-side da exportação CSV.
- [x] Implementar importação CSV Seller com prévia, validação por linha, deduplicação de SKU e gravação atômica/idempotente em lote. Código em produção; migration aplicada; gate de liberação permanece fechado até Auth/legal.
- [x] Versionar no branch a fundação do modelo canônico, os contratos de entrada e as policies RLS do Catálogo Seller.
- [ ] Implementar as operações server-side de catálogo e sincronização por APIs oficiais, com testes de contrato por conector.

## Fase 3 — Identidade e dados

- [x] Definir identidade única, workspaces e membership.
- [x] Desenhar ERD lógico, constraints, índices e operações transacionais.
- [x] Criar o projeto Supabase novo e independente na região sa-east-1.
- [x] Aplicar migrações para profiles, personal workspaces e memberships.
- [x] Aplicar RLS e grants mínimos para as três tabelas iniciais.
- [x] Aplicar e verificar provisionamento idempotente por auth.uid().
- [x] Testar em transação o isolamento entre dois usuários e reverter os dados de teste.
- [x] Versionar as seis migrações aplicadas e criar o teste pgTAP inicial.
- [x] Aplicar e validar no Supabase hospedado a migration atômica de importação CSV Seller, com RLS, grants mínimos e teste pgTAP.
- [ ] Revisar e aplicar a migração do Catálogo Seller em banco de desenvolvimento isolado.
- [x] Automatizar pgTAP na CI com Supabase CLI 3.6.0 fixada e PostgreSQL 17; Database Tests #67–#70 concluídas com sucesso em reconstrução local completa.
- [ ] Finalizar retenção/exclusão de dados.
- [ ] Selecionar KMS/secret manager.

## Fase 4 — Backend de identidade

- [x] Fixar versões de Supabase JS/SSR, lockfile npm e Supabase CLI usado pela CI.
- [x] Implementar cliente SSR/PKCE e callback seguro no código da aplicação.
- [x] Criar templates HTML transacionais de confirmação e recuperação e intersticial anti-scanner com validação estrita do host Supabase e callback interno.
- [ ] Configurar o provedor Email, Site URL, Redirect URLs e SMTP no Supabase hospedado.
- [x] Integrar confirmação de e-mail, recuperação, sessão e logout local ao frontend atrás das flags de liberação; testes reais com caixa de e-mail permanecem pendentes.
- [x] Ligar callback de confirmação legalmente validado ao provisionamento idempotente do workspace; validar o fluxo real depois da configuração hospedada.
- [x] Criar workflow independente de migrações/pgTAP na CI com Supabase CLI 3.6.0 fixada e PostgreSQL local 17.
- [x] Confirmar execução verde da workflow local de migrations e pgTAP (Database Tests #67–#70, incluindo validação pós-merge).
- [ ] Rever default privileges para supabase_admin; até lá, usar REVOKE/GRANT explícitos em cada migração.
- [x] Implementar guard server-side dinâmico para sessão confirmada, aceite legal vigente, navegação de conta e saída local dos hubs Seller/Afiliado.
- [ ] Implementar autorização completa por hub e team membership.

## Fase 5 — Billing, conexões e Garimpo

- [ ] Definir provedor de cobrança, webhooks e idempotência.
- [ ] Implementar entitlements, carteiras e ledger com concorrência segura.
- [ ] Implementar camada de credenciais cifradas e OAuth por conector.
- [ ] Confirmar o mapeamento dos sinais do Garimpo nos campos oficialmente autorizados da Shopee.
- [ ] Aprovar janela de vendas, frescor, pesos e critérios do ranking.
- [ ] Implementar conector Shopee com testes de contrato após autorização.
- [ ] Mapear APIs oficiais, escopos e elegibilidade dos demais marketplaces.
- [ ] Implementar conectores individualmente e com testes de contrato.

## Fase 6 — Operação

- [ ] Filas, workers, retries e idempotência.
- [ ] Sentry, PostHog, Vitest e Playwright.
- [ ] Avaliar Cloudflare, n8n e Rust conforme necessidade.

## Regra de entrega

Nenhuma funcionalidade será considerada concluída sem testes e evidências. Deploy e alterações em projetos hospedados exigem autorização expressa do usuário.

## Marco de aceite legal

- [x] Duas ações separadas no cadastro: aceite dos Termos e ciência da Política.
- [x] Catálogo versionado com texto integral, hash e estado de publicação.
- [x] Histórico append-only protegido por RLS e escrita exclusivamente server-side.
- [x] Comprovante HMAC vinculado ao e-mail e às versões exatas, validado no callback PKCE.
- [x] Guard de login/onboarding para exigir versões current.
- [x] Minutas não vigentes explicitamente identificadas nas rotas legais.
- [ ] Completar e obter aprovação jurídica dos textos.
- [ ] Publicar versões finais e configurar SMTP/redirects no Supabase.
- [ ] Provisionar segredos server-only e testar signup real com mailbox.



## Incremento de integração Shopee Affiliate — contrato e score v1

- [x] Reforçar validação runtime do contrato GraphQL da Shopee com schema Zod; respostas incompletas/incompatíveis falham fechadas.
- [x] Cobrir assinatura SHA-256, credenciais ausentes, validação de entrada, timeout/rede, HTTP, JSON, erros GraphQL, escalares e validação de short link com testes unitários.
- [x] Criar pontuação de oportunidade v1 explicável, com cobertura de dados e pesos versionados; score fica nulo abaixo de 55% de cobertura e cálculo/ordenação permanecem protegidos por flag independente fechada por padrão.
- [x] Preparar exibição da pontuação e composição em cada oferta, com tradução de confiança; a UI só recebe pontuação calculada quando a flag independente está habilitada.
- [x] Ocultar formulário/botão de busca e mostrar estado passivo enquanto `LUMINAR_AFFILIATE_SEARCH_RELEASED` estiver desligada.
- [x] Adicionar autorização obrigatória da equipe para PRs de forks na proteção Git da Vercel.
- [ ] Executar CI completa da branch e corrigir eventuais falhas.
- [ ] Confirmar schema, significado e janela de medição de `sales`, escala de comissão/desconto e campos disponíveis no Open API Explorer autenticado da conta Shopee.
- [ ] Executar uma consulta real de baixo volume em ambiente protegido e comparar resposta com o contrato.
- [ ] Validar empiricamente pesos e limites do score com amostra rotulada antes de usar para recomendações visíveis.
- [ ] Só então habilitar a ordenação por score com `LUMINAR_AFFILIATE_OPPORTUNITY_SCORE_RELEASED=true` e avaliar o release gate de busca com Auth/legal aprovados separadamente.



## Diagnóstico protegido da Shopee Affiliate API

- [x] Criar página e rota de diagnóstico exclusivas de Vercel Preview; em produção respondem 404.
- [x] Exigir origem same-origin, POST JSON pequeno e confirmação explícita; consultar apenas um produto com limite 1.
- [x] Retornar somente latência, paginação, quantidade e nomes de campos; nenhum valor de produto, App ID, Secret ou corpo bruto é exposto.
- [x] Testar bloqueio fora de Preview, CSRF básico, confirmação, limite de payload, sanitização e chamada única.
- [ ] Executar o diagnóstico no preview protegido por SSO e confrontar o schema observado com o Open API Explorer autenticado.


## Contrato comum de ofertas Affiliate

- [x] Definir modelo cross-marketplace com origem, coleta, produto, loja, preço, comissão, desempenho, atribuição e concorrência.
- [x] Criar primeiro adapter Shopee Affiliate para `productOfferV2`, preservando valores brutos, caminhos de origem e unidades não confirmadas.
- [x] Integrar o adapter à resposta server-side do Garimpo sem alterar rate limit, reserva de créditos, autorização ou settlement.
- [x] Exibir intervalo reportado, proveniência e limitações em detalhes progressivos na oferta.
- [ ] Executar CI completa e revisão da PR dependente da PR #18.
- [ ] Confirmar significado das métricas e unidades no Open API Explorer autenticado da Shopee antes de derivar moeda, janelas mensais ou ranking final.
- [ ] Implementar adapters individuais para Mercado Livre, Amazon, SHEIN e AliExpress somente após confirmar as respectivas APIs/programas de afiliados oficiais.


## Brazil affiliate connector prioritization (reviewed 2026-12-19)

- [x] Verify official program/API availability for Mercado Livre, Amazon Brasil, SHEIN Brasil and AliExpress.
- [ ] Finish authenticated Shopee call and confirm GraphQL field semantics.
- [ ] Verify Amazon Associates Brasil final acceptance and Creators API qualification (10 qualifying sales in the preceding 30 days) before building the adapter.
- [ ] Verify the currently supported AliExpress Affiliate API in the Portals/Open Platform console; legacy Affiliate API documentation is marked deprecated.
- [ ] Design SHEIN around its new Brazil affiliate center and platform-generated product/campaign links unless a documented approved API becomes available.
- [ ] Keep Mercado Livre affiliate flows manual or via an explicitly approved partner while its official developer docs say affiliate APIs are unavailable.
- [ ] Do not use scraping or undocumented endpoints as a substitute for missing affiliate APIs.


## Estado de conectores exposto na interface

- [x] Separar o estado de integração Affiliate e Seller por marketplace no catálogo de domínio.
- [x] Representar Shopee em validação; Amazon condicionada à elegibilidade da Creators API; Mercado Livre sem API pública Affiliate; SHEIN via plataforma nativa; AliExpress com API antiga descontinuada e substituta pendente de confirmação.
- [x] Exibir no Hub Overview o estado e o caminho operacional de cada marketplace, sem declarar conexões como prontas.
- [x] Cobrir a matriz de disponibilidade e a independência entre os hubs com testes unitários.


## Prioridade de lançamento — Shopee first (decisão de produto)

- [x] Definir Shopee como o único marketplace disponível no primeiro lançamento, cobrindo os hubs Afiliado e Seller.
- [x] Manter Mercado Livre, Amazon, SHEIN e AliExpress visíveis somente como `Em breve`, sem links de entrada ou acesso a módulos.
- [x] Separar o estado de Shopee Seller (API/credenciais Seller pendentes) do estado de Shopee Affiliate (API oficial em validação).
- [ ] Fechar autenticação e leitura real da Shopee Affiliate API, validar campos e liberar o Garimpo de forma controlada.
- [ ] Obter e validar o acesso oficial Shopee Seller/Open Platform, implementar OAuth/conexão de loja e operações necessárias de catálogo/anúncios.
- [ ] Validar os fluxos de Seller e Afiliado ponta a ponta com clientes-piloto antes de ativar a primeira cobrança/lançamento.
- [ ] Só depois do primeiro lançamento Shopee iniciar a habilitação dos demais marketplaces.


## Curadoria open source para a Luminar

- [x] Pesquisar mais de 100 resultados/candidatos GitHub em Shopee, e-commerce, PIM, filas/workflows, mídia, AI, upload, busca, analytics, suporte e integrações.
- [x] Selecionar 45 projetos finalistas com classificação entre candidato a integração, biblioteca/utilitário, referência e evitar/deferir.
- [x] Registrar licenças e alertas de uso comercial em `docs/OPEN_SOURCE_PROJECT_RESEARCH.md`.
- [ ] Revisar o Shopee TypeScript SDK e o mock Open Platform comparando cada contrato com a documentação oficial antes de qualquer adoção.
- [ ] Não adicionar dependências que dupliquem Supabase Queues, PostHog, Sentry, Resend ou a importação CSV já existente.
