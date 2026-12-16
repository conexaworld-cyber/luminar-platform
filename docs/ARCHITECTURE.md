# Arquitetura da Luminar

## Direção

Começar com um monólito modular em Next.js/TypeScript. Extrair serviços somente quando houver necessidade comprovada por carga, isolamento, segurança ou desempenho.

## Domínios

- Identity & Access: usuários, organizações, sessões e permissões.
- Billing & Entitlements: assinaturas, planos, limites e créditos.
- Seller: lojas autorizadas, catálogo, anúncios, estoque e inteligência.
- Affiliate: oportunidades, campanhas, links e desempenho.
- Marketplace Connectors: adaptadores independentes por plataforma.
- Creative: geração e biblioteca de conteúdo, habilitada conforme regras de cada marketplace.
- Intelligence: análises, recomendações e explicabilidade dos scores.

## Limites de confiança

- Tokens e segredos nunca chegam ao browser.
- RLS no PostgreSQL é camada de isolamento, não substitui autorização no servidor.
- Operações financeiras e saldo de créditos são validados no backend.
- Jobs devem ser idempotentes, rastreáveis e possuir política de retry.
- Separar dados públicos, dados privados autorizados e dados derivados pela Luminar.

## Conectores

Cada conector declara capacidades suportadas. Não criar uma interface que obrigue todos os marketplaces a oferecer as mesmas operações. Registrar escopos, limites, termos e estado de aprovação por integração.

## Processamento

Supabase Queues e workers para tarefas demoradas. n8n para automações internas, nunca como fonte da verdade de autorização ou contabilidade. Rust apenas após benchmark.

## Observabilidade e qualidade

Sentry para erros, PostHog para análise de produto com privacidade, Vitest para testes unitários e Playwright para jornadas E2E.

## Decisões pendentes

- Projeto Supabase novo e isolado.
- Provedor e estratégia de hospedagem.
- Modelo de organização/conta e assinatura combinada dos dois hubs.
- Estratégia de cache e ingestão de dados por marketplace.
