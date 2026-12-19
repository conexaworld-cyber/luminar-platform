# Luminar Platform

Plataforma multimarketplace de inteligência comercial, produtividade e crescimento.

## Visão do produto

A Luminar reúne dois hubs independentes em uma conta:

- **Luminar Seller** — inteligência e produtividade para vendedores.
- **Luminar Afiliado** — descoberta de oportunidades e ferramentas para afiliados.

Marketplaces previstos: Shopee, Mercado Livre, Amazon, SHEIN e AliExpress Brasil. Cada integração terá capacidades próprias, respeitando APIs oficiais, permissões e políticas de cada plataforma.

## Princípios

- Muita capacidade por trás. Pouca complexidade na frente.
- Interface simples de operar, premium na apresentação, responsiva e progressiva.
- Luminar tem direção visual própria, tokens de marca e composição expressiva quando a superfície pede; não usar templates genéricos como ponto de partida.
- Monólito modular TypeScript no início.
- Segredos, autorização, créditos e regras financeiras somente no backend.
- Tarefas longas processadas por filas e workers.
- Não presumir capacidades equivalentes entre marketplaces.
- O projeto legado permanece separado e preservado.

## Stack de referência

Next.js, React, TypeScript, Tailwind CSS, CSS Modules, shadcn/ui, Motion, Supabase/PostgreSQL, Supabase Queues, workers, n8n, Cloudflare, Sentry, PostHog, Vitest e Playwright. Rust será adotado somente quando medições justificarem.

## Documentação principal

- [Arquitetura](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Estado do desenvolvimento](docs/DEVELOPMENT_STATUS.md)
- [Contexto de design para Open Design](DESIGN.md)
- [Brief de Open Design](docs/OPEN_DESIGN_BRIEF.md)
- [Open Design — Motion & Visual Craft Playbook](docs/OPEN_DESIGN_MOTION_PLAYBOOK.md)
- [Open Design — Luminar Core](docs/OPEN_DESIGN_LUMINAR_CORE.md)
- [Instruções para agentes](AGENTS.md)
- [Open Design — Catálogo de Produtos do Seller](docs/OPEN_DESIGN_SELLER_CATALOG.md)
- [Plano ECC — Catálogo de Produtos do Seller](docs/PLANS/FEATURE-SELLER-CATALOG.md)
- [ADR-0009 — modelo canônico do Catálogo Seller](docs/ADR/0009-canonical-seller-catalog.md)
- [Testes de banco e pgTAP](docs/DATABASE_TESTING.md)
- [Estratégia de engenharia e entrega estável](docs/ENGINEERING_DELIVERY_STRATEGY.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Fluxo de autenticação](docs/AUTH_UX_FLOW.md)
- [Integração Supabase Auth](docs/AUTH_INTEGRATION.md)
- [Open Design — aceite legal](docs/OPEN_DESIGN_LEGAL-CONSENT.md)
- [Plano ECC — aceite legal](docs/PLANS/FEATURE-LEGAL-CONSENT.md)
- [Minuta interna dos Termos](docs/legal/TERMS_OF_USE_DRAFT.txt)
- [Minuta interna da Política de Privacidade](docs/legal/PRIVACY_NOTICE_DRAFT.txt)
- [Open Design — Garimpo Afiliado/Shopee](docs/OPEN_DESIGN_SHOPEE-GARIMPO.md)
- [Plano ECC — Garimpo Afiliado/Shopee](docs/PLANS/FEATURE-SHOPEE-AFFILIATE-GARIMPO.md)

### Identidade, dados e segurança

- [Modelo de dados e ERD](docs/DATA_MODEL.md)
- [Identidade, workspaces e acesso](docs/IDENTITY_AND_ACCESS.md)
- [Matriz de grants e RLS](docs/RLS_POLICY_MATRIX.md)
- [Threat model](docs/SECURITY_THREAT_MODEL.md)
- [ADR-0003 — proteção de credenciais marketplace](docs/ADR-0003-MARKETPLACE-CREDENTIALS.md)
- [ADR-0004 — provisionamento do workspace pessoal](docs/ADR-0004-PERSONAL-WORKSPACE-PROVISIONING.md)
- [Guardrails atuais de Supabase](docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md)
- [Bootstrap do banco de dados](docs/DATABASE_BOOTSTRAP.md)
- [Governança de retenção e prontidão](docs/RETENTION_RELEASE_READINESS.md)
- [Histórico de revisão jurídica de retenção](docs/RETENTION_POLICY_REVIEW_HISTORY.md)
- [Provisionamento controlado dos papéis administrativos](docs/PRIVACY_ADMIN_ROLE_PROVISIONING.md)
- [ADR-0008 — registro operacional de evidências](docs/ADR/0008-versioned-operational-retention-evidence.md)

## Estado atual

- Home e entradas para Seller/Afiliado implementadas.
- Shell compartilhado para Seller e Afiliado implementado com navegação responsiva, alternância entre hubs e indicação da seção ativa.
- Garimpo Shopee integrado ao shell do Afiliado, mantendo o estado explícito de conexão pendente.
- Catálogo Seller em /seller/products, com busca, filtros, cadastro/edição, detalhes por produto e exportação CSV pt-BR que respeita a busca e o status selecionados; detalhes e exportação consultam apenas dados do workspace autenticado, sem dados demonstrativos. A importação CSV com prévia e lote atômico está em desenvolvimento, com gate fechado até a migration passar pela CI do banco e ser aplicada no ambiente correspondente.
- Modelo canônico Seller com conexões sem tokens, produtos, anúncios por conexão e eventos append-only; consultas de detalhe usam a sessão autenticada, escopo de workspace e RLS.
- Contratos Zod para produto e anúncio e testes unitários adicionados; teste pgTAP com 57 assertions versionado.
- Workflow independente de migrações e pgTAP usa Supabase CLI 3.6.0 fixada, PostgreSQL local 17 e não acessa projetos hospedados.
- Os hubs exibem explicitamente estados de prévia, conexão não configurada e módulos em desenvolvimento; não há métricas comerciais simuladas.
- Fluxos de cadastro, login, recuperação e onboarding conectados a server actions Supabase atrás de flags desligadas por padrão.
- Catálogo legal versionado e histórico append-only de aceite/ciência implementados; os documentos atuais são minutas draft, não vigentes.
- Primeira tela responsiva do Garimpo Shopee integrada ao workspace do Afiliado; permanece prévia, não integração ativa.
- Contrato de domínio define origem, período, moeda e prontidão das evidências, sem score ou ranking.
- Projeto Supabase novo em São Paulo foi criado; profiles, workspaces e memberships iniciais estão implantados com RLS e grants mínimos.
- SSR/Auth implementados atrás de LUMINAR_AUTH_ENABLED=false e LUMINAR_LEGAL_CONSENT_READY=false; SMTP e redirects ainda não foram configurados.
- Cadastro exige duas confirmações independentes (Termos e ciência da Política); o registro é server-side e o Auth real segue bloqueado até revisão jurídica, SMTP e redirects.
- Nenhum e-mail real foi enviado ou testado.
- Main publicada em produção pelo Vercel; commit atual de produção validado com resposta HTTP 200. Auth e chamadas comerciais do Garimpo permanecem bloqueados pelos release gates.

**Deploys seguem os gates de qualidade e as autorizações operacionais vigentes. O projeto legado permanece intocado.**
