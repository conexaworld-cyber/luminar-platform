# Luminar Platform

Plataforma multimarketplace de inteligência comercial, produtividade e crescimento.

## Visão do produto

A Luminar reúne dois hubs independentes em uma conta:

- **Luminar Seller** — inteligência e produtividade para vendedores.
- **Luminar Afiliado** — descoberta de oportunidades e ferramentas para afiliados.

Marketplaces previstos: Shopee, Mercado Livre, Amazon, SHEIN e AliExpress Brasil. Cada integração terá capacidades próprias, respeitando APIs oficiais, permissões e políticas de cada plataforma.

## Princípios

- Muita capacidade por trás. Pouca complexidade na frente.
- Interface clean, objetiva, responsiva e progressiva.
- Monólito modular TypeScript no início.
- Segredos, autorização, créditos e regras financeiras somente no backend.
- Tarefas longas processadas por filas e workers.
- Não presumir capacidades equivalentes entre marketplaces.
- O projeto legado permanece separado e preservado.

## Stack de referência

Next.js, React, TypeScript, Tailwind CSS, CSS Modules, shadcn/ui, Motion, Supabase/PostgreSQL, Supabase Queues, workers, n8n, Cloudflare, Sentry, PostHog, Vitest e Playwright. Rust será adotado somente quando medições justificarem.

## Desenvolvimento

Consulte:

- [Arquitetura](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Brief de Open Design](docs/OPEN_DESIGN_BRIEF.md)

## Estado

Fundação documental inicial. Integrações, autenticação, banco, filas e funcionalidades ainda precisam ser implementadas e testadas.

**Deploys não fazem parte desta etapa.**
