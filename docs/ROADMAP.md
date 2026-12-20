# Roadmap de implantação

Garimpo na [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23) · favoritos (até 20), comparação lado a lado (até 3, entre buscas/páginas) e encaminhamento do nome editável ao Estúdio. Seleção somente em memória na tela, descartada ao sair/atualizar; não há persistência, links de afiliado no handoff ou consumo de créditos. Dados comparados são snapshots com data de consulta. Código `8de1403a35e8ba490dcddc5c3532eb069153ee92` aprovado em [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50686133151) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50686133117). [Preview READY](https://luminar-platform-2aynm9j5j-conexa-ia.vercel.app/affiliate/shopee/garimpo). No navegador, nome pré-preenchido e briefing organizado com sucesso. A busca real retornou erro GraphQL Shopee 10000 em duas tentativas; favoritos e comparação têm testes unitários de identidade/limites, mas a validação visual e funcional com ofertas reais ainda está pendente. Nenhuma alteração no banco hospedado, credenciais, flags comerciais ou produção. Próximo passo: confirmar resposta da API e validar a seleção real; persistência somente após revisão de retenção e isolamento.

## Integração em desenvolvimento — integration/shopee-workspaces

Esta branch reúne as PRs [#20](https://github.com/conexaworld-cyber/luminar-platform/pull/20) (`759641d520cee884e53ad948dc2fc71a62fcfae9`) e [#22](https://github.com/conexaworld-cyber/luminar-platform/pull/22) (`b3c84e8314cbbd454ab0b8e6f236a76602cdfb86`). O layout dos hubs usa a disponibilidade por marketplace e perfil. Garimpo e Estúdio continuam em prévia. Nenhum acesso comercial foi liberado.

Quatro migrações receberam os identificadores já presentes no histórico hospedado, preservando os blobs SQL e a ordem. Não reaplicar as versões antigas. Validar em banco local descartável. Em outros ambientes já inicializados, comparar o histórico antes de qualquer sincronização.

Os resultados individuais abaixo pertencem às branches de origem. Para esta integração, verificar [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/quality.yml?query=branch%3Aintegration%2Fshopee-workspaces) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/database-tests.yml?query=branch%3Aintegration%2Fshopee-workspaces) no SHA da PR. Sem alteração da produção.

## Histórico da PR #22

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
- [x] Implementar Server Actions e RPCs transacionais para consulta, criação e edição do Catálogo Seller, com autorização de workspace/entitlement e testes pgTAP locais.
- [ ] Validar o CRUD completo com sessão Auth real contra Supabase local via integração/E2E; cobrir arquivamento e casos negativos.
- [ ] Implementar sincronização e operações por APIs oficiais, com testes de contrato por conector.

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
- [x] Reconstruir a stack Supabase local a partir das migrations versionadas e executar pgTAP com sucesso na CI Database Tests #50567711174 (HEAD dc2ac07).
- [ ] Executar testes autenticados HTTP/E2E do CRUD Seller contra Supabase local com fixtures sintéticas e ambiente explicitamente isolado.
- [ ] Revisar e aprovar qualquer migration Seller para ambiente remoto de desenvolvimento em etapa separada, somente após autorização.
- [x] Automatizar pgTAP na CI com Supabase CLI 3.6.0 fixada e PostgreSQL 17; Database Tests #67–#70 concluídas com sucesso em reconstrução local completa.
- [ ] Finalizar retenção/exclusão de dados.
- [ ] Validar o ciclo de vida de credenciais no Supabase Vault escolhido na PR #15 antes do OAuth.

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


## Estado do incremento atual — 2026-12-19

- [x] Redesenhar home pública e visões gerais Seller/Afiliado (PR #22).
- [x] Adicionar estrutura visual inicial do Estúdio de Conteúdo Afiliado sem geração real nem consumo de créditos.
- [x] Melhorar campos do formulário do Catálogo Seller e organização dos campos logísticos.
- [x] Quality #50567711210 verde no HEAD dc2ac07, incluindo Playwright E2E.
- [x] Database Tests #50567711174 verde no HEAD dc2ac07, incluindo rebuild local completo e pgTAP.
- [ ] Implementar/validar testes autenticados de ponta a ponta do CRUD Seller no Supabase local.
- [ ] Rever briefs/contratos após cada etapa e manter os estados de release verdadeiros.
- [ ] Merge e deploy somente após autorização expressa do usuário.

## Integração e publicação

- [x] Verificar as seis rotas públicas e de prévia da PR #22 e o diagnóstico simulado da PR #20 separadamente.
- [x] Conciliar os quatro identificadores de migração divergentes após comparação do SQL.
- [x] Integrar em branch de teste as mudanças compartilhadas de hubs, catálogo, testes e documentação das PRs #20 e #22.
- [ ] Reexecutar Quality e Database Tests e validar o preview combinado.
- [ ] Após autorização expressa, promover o código validado para main e conferir a publicação na Vercel. Preservar as flags de Auth e Shopee até a validação real.
