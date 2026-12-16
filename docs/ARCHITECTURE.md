# Arquitetura da Luminar

## Direção

Começar com um monólito modular em Next.js/TypeScript. Extrair serviços somente quando houver necessidade comprovada por carga, isolamento, segurança ou desempenho.

## Domínios

- Identity & Access: uma identidade Auth, perfis, workspaces, memberships e autorização.
- Billing & Entitlements: assinaturas independentes por hub, planos, limites e créditos.
- Seller: lojas autorizadas, catálogo, anúncios, estoque e inteligência.
- Affiliate: oportunidades, campanhas, links e desempenho.
- Marketplace Connectors: adaptadores independentes por plataforma e grants por capacidade.
- Creative: geração e biblioteca de conteúdo, habilitada conforme regras de cada marketplace.
- Intelligence: análises, recomendações e explicabilidade dos scores.

## Identidade e multi-tenancy

- Supabase Auth é a fonte de verdade para credenciais, verificação de e-mail e sessões.
- Um workspace é a fronteira de tenant; a primeira versão provisiona um workspace pessoal por usuário.
- Seller e Afiliado são hubs distintos: assinatura, entitlement, carteira e consumo separados.
- A escolha de hub no onboarding é preferência de navegação, nunca concessão de plano.
- Membership válida é necessária, mas não suficiente: operações hub-specific exigem entitlement correspondente.
- ERD e constraints: docs/DATA_MODEL.md.

## Limites de confiança e credenciais

- Tokens e segredos nunca chegam ao browser.
- Metadados das conexões ficam separados das credenciais cifradas em schema privado.
- Criptografia de envelope e seleção do KMS/secret manager: docs/ADR-0003-MARKETPLACE-CREDENTIALS.md.
- RLS no PostgreSQL é camada de isolamento, não substitui autorização no servidor.
- Grants e RLS são controles independentes.
- Operações financeiras e saldo de créditos são validados no backend.
- Jobs devem ser idempotentes, rastreáveis e possuir política de retry.

## Conectores

Cada conector declara capacidades suportadas. Não criar uma interface que obrigue todos os marketplaces a oferecer as mesmas operações. Registrar escopos, limites, termos e estado de aprovação por integração.

## Processamento

Supabase Queues e workers para tarefas demoradas. n8n para automações internas, nunca como fonte da verdade de autorização ou contabilidade. Rust apenas após benchmark.

## Observabilidade e qualidade

Sentry para erros, PostHog para análise de produto com privacidade, Vitest para testes unitários e Playwright para jornadas E2E. Sanitizar PII, tokens e identificadores sensíveis.

## Decisões pendentes

- Projeto Supabase novo e independente, sem reaproveitar o projeto legado.
- KMS/secret manager para credenciais de marketplace.
- Provedor e estratégia de hospedagem.
- Provedor de cobrança e contratos de webhook.
- Modelo de retenção, exportação e exclusão.
- Estratégia de cache e ingestão de dados por marketplace.
