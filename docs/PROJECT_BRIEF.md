# Luminar — Brief completo do projeto e handoff para IA

## Integração em desenvolvimento — integration/shopee-workspaces

Esta branch reúne as PRs [#20](https://github.com/conexaworld-cyber/luminar-platform/pull/20) (`759641d520cee884e53ad948dc2fc71a62fcfae9`) e [#22](https://github.com/conexaworld-cyber/luminar-platform/pull/22) (`b3c84e8314cbbd454ab0b8e6f236a76602cdfb86`). O layout dos hubs usa a disponibilidade por marketplace e perfil. Garimpo e Estúdio continuam em prévia. Nenhum acesso comercial foi liberado.

Quatro migrações receberam os identificadores já presentes no histórico hospedado, preservando os blobs SQL e a ordem. Não reaplicar as versões antigas. Validar em banco local descartável. Em outros ambientes já inicializados, comparar o histórico antes de qualquer sincronização.

Os resultados individuais abaixo pertencem às branches de origem. Para esta integração, verificar [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/quality.yml?query=branch%3Aintegration%2Fshopee-workspaces) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/database-tests.yml?query=branch%3Aintegration%2Fshopee-workspaces) no SHA da PR. Sem alteração da produção.

## Histórico da PR #22

**Documento de onboarding de produto, engenharia e operação.**  
**Atualizado:** 19 de dezembro de 2026.  
**Repositório:** conexaworld-cyber/luminar-platform.  
**PR ativa:** https://github.com/conexaworld-cyber/luminar-platform/pull/22.

Este documento existe para que uma nova pessoa, equipe ou agente de IA consiga entender o que é a Luminar, por que está sendo construída, quais decisões já foram tomadas, o que está realmente implementado, o que continua bloqueado e como continuar sem quebrar o projeto.

## 1. Resumo executivo

Luminar é uma plataforma SaaS multimarketplace que organiza duas jornadas independentes dentro da mesma conta:

1. **Luminar Seller:** gestão e inteligência da operação de vendedores.
2. **Luminar Afiliado:** descoberta de oportunidades, divulgação e ferramentas de conteúdo para afiliados.

A ambição é suportar Shopee, Mercado Livre, Amazon, SHEIN e AliExpress Brasil, respeitando as capacidades e políticas de cada API. O primeiro foco de implementação é Shopee Seller e Shopee Afiliado. Não se deve apresentar um marketplace como integrado apenas porque aparece na interface.

A estratégia de produto é oferecer muitos recursos com baixa complexidade de operação. A experiência deve ser premium, rápida, clara, responsiva e sem dados fictícios.

## 2. Objetivos e modelo de produto

### 2.1 Conta e hubs

- Uma identidade Luminar pode acessar os dois hubs.
- Assinaturas Seller e Afiliado são independentes.
- Entitlements, permissões, carteiras e consumo de créditos são separados por hub.
- Workspace é a fronteira de isolamento de dados.
- Membership, role e entitlement são verificações distintas. Estar no workspace não concede automaticamente acesso ao hub.
- Roles iniciais incluem owner, admin, member e analyst; analyst é somente leitura para operações de escrita do catálogo.

### 2.2 Seller

Objetivo: dar ao vendedor um lugar consistente para organizar produtos, anúncios e operação entre canais.

Primeiro módulo: **Catálogo de Produtos**:
- produto canônico Luminar;
- SKU, marca, GTIN/EAN, categoria, descrição e condição;
- status draft, active e archived;
- peso em gramas e dimensões em milímetros;
- anúncios/listings específicos por conexão e marketplace;
- origem, estado de conexão e histórico de sincronização;
- isolamento por workspace.

O produto canônico não deve ser confundido com um anúncio de marketplace. O mesmo produto pode ter listings diferentes por canal.

### 2.3 Afiliado

Objetivo: ajudar afiliados a encontrar oportunidades, organizar campanhas e criar conteúdo.

Primeiro foco: **Garimpo Shopee**:
- sinais planejados: vendas numa janela confirmada, comissão com moeda/tipo claro e concorrência entre afiliados;
- cada sinal precisa ter origem, período, atualização e definição verificável;
- não exibir score/ranking quando os dados não forem suficientes;
- diferenciar ausência de resultados de indisponibilidade/falha de API;
- busca real permanece atrás de release gate.

**Estúdio de Conteúdo**:
- a estrutura visual inicial está em /affiliate/studio;
- neste momento é interface/briefing, não uma geração real;
- não há chamadas de modelo, reserva de créditos, cobrança ou entrega de vídeo/imagem;
- formatos e modelos só devem ser ligados após contrato, segurança, custo, entitlement e política de conteúdo aprovados.

## 3. Marketplaces e integrações

Marketplaces no horizonte:
- Shopee;
- Mercado Livre;
- Amazon;
- SHEIN;
- AliExpress Brasil.

Regras:
- Cada conector declara capacidades reais, escopos, limitações, quotas e elegibilidade.
- Não criar abstração que force todos os canais a oferecer os mesmos recursos.
- Usar APIs oficiais e respeitar termos, limites, aprovações e regras de cada programa.
- Shopee Affiliate Open API e Shopee Seller Open Platform são produtos diferentes, com credenciais e fluxos diferentes.
- Ter App ID/Secret de Affiliate não prova que OAuth Seller esteja configurado.
- Credenciais não devem aparecer no browser, commits, logs, issues ou documentação.
- A existência de credenciais não libera automaticamente busca, importação ou publicação.

## 4. UX e direção visual

Princípio central: **Muita capacidade por trás. Pouca complexidade na frente.**

- Identidade visual própria Luminar, sem copiar referências.
- Interfaces premium, mas funcionais, com hierarquia clara e pouca poluição.
- Mostrar primeiro as ações essenciais e revelar opções avançadas progressivamente.
- Hubs Seller e Afiliado compartilham shell e navegação, mas cada módulo pode ter composição adequada à tarefa.
- Workspaces operacionais devem priorizar velocidade, legibilidade e densidade útil.
- Landing/marketing pode usar composição editorial e motion mais expressivo.
- Não usar longas cenas pinned, parallax ou motion que atrase formulários, tabelas, filtros e catálogo.
- Respeitar teclado, foco visível, toque, zoom, responsive, prefers-reduced-motion e fallback sem mídia.
- Não inventar números, vendas, comissões, saldos, pedidos, rankings ou conexão.

Documentos obrigatórios:
- DESIGN.md;
- docs/DESIGN_SYSTEM.md;
- docs/OPEN_DESIGN_BRIEF.md;
- docs/OPEN_DESIGN_MOTION_PLAYBOOK.md;
- brief específico do módulo.

ECC e Open Design são referências de processo e validação. Um agente só pode afirmar que executou uma skill se a skill estiver disponível e seu uso tiver sido confirmado no runtime.

## 5. Stack e arquitetura

Stack de referência:
- Next.js / React / TypeScript;
- Tailwind CSS, CSS Modules, shadcn/ui e Motion;
- Supabase Auth, PostgreSQL, RLS, RPCs e Storage conforme necessário;
- Supabase Queues e workers para tarefas demoradas;
- n8n para automações auxiliares, nunca como autoridade de autorização ou ledger;
- Cloudflare, Sentry e PostHog;
- Vitest e Playwright;
- Rust apenas se benchmark demonstrar necessidade.

Começar com monólito modular TypeScript. Não fragmentar em microserviços sem necessidade real.

Domínios:
- Identity & Access;
- Billing & Entitlements;
- Seller;
- Affiliate;
- Marketplace Connectors;
- Creative;
- Intelligence.

Segurança:
- Supabase Auth é fonte de verdade de identidade e sessão.
- Workspace é a fronteira multi-tenant.
- RLS é camada de isolamento, não substitui validação server-side.
- Grants e RLS são controles independentes.
- Operações privilegiadas devem ser RPCs transacionais que verificam sessão, usuário confirmado, legal vigente, membership, role e entitlement.
- Cookies/IDs de workspace são seletores, nunca credenciais de autorização.
- Leituras do browser usam sessão autenticada e RLS.
- Não usar service_role para CRUD normal do usuário.
- Tokens de marketplace devem ser guardados em storage privado cifrado após seleção/validação do KMS ou secret manager.

## 6. Estado técnico atual

### 6.1 Branch e PR

- PR #22: home pública e visões gerais dos hubs, com incrementos de UI e Seller/Studio.
- Branch: feat/premium-home-experience.
- Head do incremento de código validado: dc2ac0768f1d301d00ca3a1113712ab2d07eb256.
- PR aberta, não mesclada.
- Alterações de documentação deste handoff estão sendo adicionadas à mesma branch.
- Não fazer merge nem deploy sem autorização explícita.

### 6.2 Home e hubs

Implementado no branch:
- home pública redesenhada;
- visão geral Luminar Seller;
- visão geral Luminar Afiliado;
- Shopee como primeiro foco;
- outros quatro marketplaces indicados como “Em breve”;
- estados claros de prévia, conexão não configurada e módulos em desenvolvimento;
- sem métricas comerciais fictícias;
- navegação responsiva e testes mobile sem overflow horizontal.

### 6.3 Catálogo Seller

Há código implementado para:
- listagem server-side de produtos;
- consulta de detalhes e listings por produto;
- criação e edição por Server Actions;
- validação de entrada com Zod;
- workspace selecionado validado por membership;
- entitlement Seller consultado no servidor;
- RPCs PostgreSQL para criação e atualização, com autorização transacional;
- arquivamento como status, sem hard-delete;
- modelo canônico, listings e histórico de sincronização append-only;
- exportação CSV e estrutura de importação CSV descritas nos documentos de status/roadmap, com gates de liberação próprios.

A interface e os contratos não significam que a operação está liberada em produção. Auth e legal seguem bloqueados. O próximo passo é teste autenticado de ponta a ponta contra Supabase local.

### 6.4 Banco e CI

- Supabase CLI fixada em 3.6.0.
- PostgreSQL local 17.
- Workflow Database Tests reconstrói a stack isolada a partir de todas as migrations versionadas e executa pgTAP.
- Database Tests #50567711174 passou no head dc2ac07.
- Quality #50567711210 passou no mesmo head: npm ci, TypeScript, ESLint, unit, build, Chromium, Playwright E2E e upload de evidências.
- Testes pgTAP cobrem schema, grants/RLS, isolamento, RPCs transacionais, membership, entitlement, legal, bloqueios e arquivamento.
- O workflow local não usa credenciais de produção e não aplica migrations no projeto Supabase hospedado.
- Migrations presentes no branch não devem ser descritas como migrations hospedadas/aplicadas.

### 6.5 Auth e legal

- Fluxos SSR/PKCE, confirmação, recuperação, sessão e logout existem no código.
- Flags LUMINAR_AUTH_ENABLED e LUMINAR_LEGAL_CONSENT_READY permanecem desligadas para os ambientes hospedados.
- Documentos legais atuais são minutas draft, não aprovadas e não publicáveis.
- SMTP, Site URL, Redirect URLs e validação com mailbox real ainda precisam do processo de liberação.
- Não ativar Auth nem consentimento por iniciativa do agente.

### 6.6 Vercel e deploy

- Preview Vercel já encontrou limite de builds (build-rate-limit); não fazer upgrade automaticamente.
- GitHub Actions Quality e Database Tests passaram separadamente.
- PR #22 não foi mesclada nem implantada.
- Não fazer builds desnecessários, upgrade de plano, merge ou deploy sem solicitação expressa.

## 7. Próxima tarefa obrigatória

**Validar CRUD Seller autenticado contra Supabase local.**

Ordem sugerida:
1. Inspecionar workflows, migrations, Server Actions e helpers de Auth existentes.
2. Criar fixture/seed apenas local com usuários sintéticos confirmados, versões legais publicadas de teste, acceptances, memberships e entitlement Seller.
3. Garantir que a configuração de teste falhe de forma fechada se URL/ref não for local.
4. Criar sessão autenticada no Supabase local com fluxo suportado; não simular usuário apenas definindo cookie de aplicação.
5. Testar listagem, detalhe, criação, edição e arquivamento pela rota/Server Actions reais.
6. Cobrir negativos: sem sessão, usuário não confirmado, sem aceite legal, sem membership, membership suspensa, role analyst, entitlement ausente/suspenso, ID de produto de outro workspace, SKU duplicado, payload inválido e workspace spoofing.
7. Verificar que dados não vazam entre dois usuários/workspaces.
8. Rodar pgTAP, unit, Quality e Playwright no mesmo commit.
9. Corrigir até todos os gates verdes e registrar links/resultados.
10. Não tocar no Supabase hospedado nem ativar Auth remoto.

## 8. Backlog de produto depois do CRUD local

Prioridade após o gate:
1. Fechar testes autenticados de CRUD Seller.
2. Revisar UX e estados de erro/sucesso do catálogo com dados reais sintéticos.
3. Definir e validar conectores oficiais Seller, começando pela Shopee, sem presumir que Affiliate API cubra Seller.
4. Selecionar KMS/secret manager e concluir modelo de credenciais cifradas antes de armazenar OAuth tokens.
5. Definir billing, entitlements, créditos, reserva/captura/estorno e idempotência.
6. Validar APIs e escopos oficiais do Garimpo Shopee e manter release gate fechado até contrato comprovado.
7. Evoluir Estúdio de Conteúdo depois de aprovar modelos, custos, qualidade, créditos e regras de marketplace.
8. Mapear e implementar demais marketplaces um a um.
9. Filas, workers, observabilidade e hardening operacional.

## 9. Regras de colaboração para qualquer IA

- Não começar a codificar sem ler AGENTS.md, task.md e este brief.
- Antes de afirmar status, verificar branch, HEAD, PR e runs mais recentes.
- Usar os documentos feature-specific e ADRs antes de alterar arquitetura.
- Não duplicar implementações existentes; primeiro inspecionar código e testes.
- Não atualizar dependências ou introduzir bibliotecas sem necessidade e justificativa.
- Não fabricar dados ou resultados.
- Não incluir segredos ou dados pessoais em commits, logs, fixtures compartilhadas ou documentação.
- Não aplicar migrations remotas, editar secrets, ligar flags, fazer merge ou deploy sem autorização explícita.
- Atualizar task.md, README.md e DEVELOPMENT_STATUS.md no fim de cada incremento relevante.
- Registrar o que foi realmente testado, no commit exato, com links verificáveis.
- Se uma etapa depender de configuração humana, explicar exatamente a dependência e parar antes de realizar ação remota.

## 10. Mapa de documentos específicos

- Arquitetura: docs/ARCHITECTURE.md
- Roadmap: docs/ROADMAP.md
- Estado e histórico: docs/DEVELOPMENT_STATUS.md
- Tarefas ativas: task.md
- Instruções de agente: AGENTS.md
- Banco local e pgTAP: docs/DATABASE_TESTING.md
- Guardrails Supabase: docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md
- Modelo de dados: docs/DATA_MODEL.md
- Identidade e acesso: docs/IDENTITY_AND_ACCESS.md
- RLS: docs/RLS_POLICY_MATRIX.md
- Seller Open Design: docs/OPEN_DESIGN_SELLER_CATALOG.md
- Affiliate Studio Open Design: docs/OPEN_DESIGN_AFFILIATE_STUDIO.md
- Seller ECC plan: docs/PLANS/FEATURE-SELLER-CATALOG.md
- Garimpo Open Design: docs/OPEN_DESIGN_SHOPEE-GARIMPO.md
- Garimpo ECC plan: docs/PLANS/FEATURE-SHOPEE-AFFILIATE-GARIMPO.md
- Legal review: docs/legal/LEGAL_REVIEW_BRIEF.md
- Privacy/retention: docs/RETENTION_RELEASE_READINESS.md
