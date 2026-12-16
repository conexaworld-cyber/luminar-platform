# Roadmap de implantação

## Fase 1 — Fundação
- [x] Criar repositório independente.
- [x] Registrar visão, princípios e stack.
- [ ] Instalar dependências e executar build/typecheck/lint/testes.
- [ ] Consolidar design tokens e componentes base.

## Fase 2 — Produto e experiência
- [ ] Validar arquitetura de navegação com Open Design.
- [ ] Definir jornadas de entrada e seleção Seller/Afiliado.
- [ ] Projetar estados vazios, onboarding e responsividade.

## Fase 3 — Backend
- [ ] Criar projeto Supabase novo.
- [ ] Modelar identidade, organizações, permissões e RLS.
- [ ] Modelar planos, assinaturas, entitlements e ledger de créditos.

## Fase 4 — Conectores
- [ ] Mapear APIs oficiais, escopos e elegibilidade de cada marketplace.
- [ ] Implementar conectores individualmente e com testes de contrato.
- [ ] Não habilitar automações sem autorização documentada.

## Fase 5 — Operação
- [ ] Filas, workers, retries e idempotência.
- [ ] Sentry, PostHog, Vitest e Playwright.
- [ ] Avaliar Cloudflare, n8n e Rust conforme necessidade.

## Regra de entrega

Nenhuma funcionalidade será considerada concluída sem testes e evidências. Deploy exige autorização expressa do usuário.
