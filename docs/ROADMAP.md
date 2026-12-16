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

## Fase 3 — Identidade e dados

- [x] Definir identidade única, workspaces e membership.
- [x] Definir assinaturas e entitlements independentes por hub.
- [x] Desenhar ERD lógico, constraints, índices e operações transacionais.
- [x] Atualizar threat model e matriz RLS.
- [x] Registrar provisionamento idempotente do workspace pessoal.
- [x] Registrar proteção de credenciais de marketplace.
- [ ] Definir retenção/exclusão de dados.
- [ ] Selecionar KMS/secret manager.
- [ ] Criar projeto Supabase novo e independente, com autorização e orçamento confirmados.

## Fase 4 — Backend de identidade

- [ ] Fixar versões de Supabase JS/SSR/CLI e lockfile.
- [ ] Configurar Supabase Auth com SSR/PKCE e e-mail.
- [ ] Criar migrações locais revisadas para perfis, workspaces e memberships.
- [ ] Criar grants explícitos e RLS por tabela.
- [ ] Criar testes pgTAP positivos e negativos entre usuários/workspaces.
- [ ] Implementar provisionamento idempotente e autorização por hub.

## Fase 5 — Billing e conexões

- [ ] Definir provedor de cobrança, webhooks e idempotência.
- [ ] Implementar entitlements, carteiras e ledger com concorrência segura.
- [ ] Implementar camada de credenciais cifradas e OAuth por conector.
- [ ] Mapear APIs oficiais, escopos e elegibilidade de cada marketplace.
- [ ] Implementar conectores individualmente e com testes de contrato.

## Fase 6 — Operação

- [ ] Filas, workers, retries e idempotência.
- [ ] Sentry, PostHog, Vitest e Playwright.
- [ ] Avaliar Cloudflare, n8n e Rust conforme necessidade.

## Regra de entrega

Nenhuma funcionalidade será considerada concluída sem testes e evidências. Deploy e alterações em projetos hospedados exigem autorização expressa do usuário.
