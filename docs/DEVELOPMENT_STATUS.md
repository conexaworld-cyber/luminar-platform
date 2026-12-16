# Estado do desenvolvimento

Atualizado em 2026-12-16.

## Entregue no repositório

- Repositório independente e documentação inicial.
- Configuração inicial Next.js/React/TypeScript e Tailwind v4.
- Catálogo tipado dos cinco marketplaces e matriz de capacidades planejadas versus validadas.
- Geração de conteúdo para afiliados limitada inicialmente à Shopee no catálogo de capacidades.
- Design system inicial documentado em docs/DESIGN_SYSTEM.md.
- Home responsiva com entrada para Seller e Afiliado.
- Páginas iniciais dos dois hubs com estados honestos de integração em validação.
- Prévia interativa das telas /register, /login, /forgot-password, /email-confirmation e /onboarding.
- Fluxo de autenticação documentado com confirmação de e-mail, recuperação e escolha de ambiente.
- Testes Playwright dos fluxos de conta, navegação, validação e viewport mobile.
- CI executa TypeScript, ESLint, testes unitários, build de produção e E2E no Chromium contra next start.
- Capturas desktop/mobile geradas e armazenadas como artefatos do GitHub Actions.
- Modelo de identidade única, workspaces, memberships, entitlements, conexões e ledger.
- ERD lógico, constraints, índices e limites de schema documentados em docs/DATA_MODEL.md.
- Decisão de proteção de credenciais de marketplace em docs/ADR-0003-MARKETPLACE-CREDENTIALS.md.
- Decisão de provisionamento idempotente de workspace em docs/ADR-0004-PERSONAL-WORKSPACE-PROVISIONING.md.
- Guardrails atuais de Supabase SSR, Data API, grants, RLS e CLI em docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md.
- Threat model e matriz de RLS atualizados para o modelo lógico.
- Plano ECC e contrato Open Design do Garimpo Shopee registrados em docs/PLANS/FEATURE-SHOPEE-AFFILIATE-GARIMPO.md e docs/OPEN_DESIGN_SHOPEE-GARIMPO.md.
- Contrato TypeScript de evidências do Garimpo com origem verificável, horário de observação, período de vendas, moeda de comissão e checagem de prontidão dos sinais.
- Testes unitários para sinais completos, parciais, ausentes, moeda sem código e evidência inválida.

## Validação confirmada

- GitHub Actions run 49923831190 passou instalação, TypeScript, ESLint, testes unitários, build de produção, instalação do Chromium, 12 testes E2E e upload das evidências.
- Artefato da execução: [luminar-browser-evidence](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/49923831190/artifacts/17058235676).
- As capturas desktop/mobile da prévia de autenticação foram inspecionadas em execução anterior aprovada.
- O PR continua draft e não foi mesclado.
- O código de autenticação continua sendo uma prévia local; nenhum usuário, sessão, e-mail ou workspace real é criado.

## Próxima etapa

- Validar este commit documental pela CI antes de atualizar o estado de desenvolvimento novamente.
- Confirmar o mapeamento real dos campos Shopee somente após acesso/documentação autorizados.
- Definir a semântica da concorrência de afiliados, janela temporal, frescor, pesos e regra de ranking do Garimpo.
- Aplicar a referência visual Vallmax aprovada à jornada do Garimpo, sem redesign. A fonte visual ainda não está disponível no repositório novo nem na biblioteca de arquivos desta conversa.
- Finalizar regras de retenção/exclusão e selecionar KMS/secret manager.
- Criar um projeto Supabase novo e independente somente após autorização explícita de criação; a cotação atual para a organização conexaworld foi de US$ 0/mês.
- Implementar migrações e políticas RLS em ambiente local/dev, com testes pgTAP negativos.
- Implementar Supabase Auth com SSR/PKCE, confirmação de e-mail, recuperação, sessão e provisionamento idempotente.

## Ainda não implementado

- Autenticação real, sessão e autorização.
- Banco de dados, tabelas, grants e políticas RLS.
- KMS/secret manager e credenciais cifradas de marketplaces.
- Conexões oficiais com marketplaces.
- Mapeamento e disponibilidade dos campos reais de vendas, comissão e concorrência da Shopee.
- Score, pesos e ranking do Garimpo.
- Interface visual do Garimpo e filtros operacionais.
- Assinaturas, pagamentos, créditos, filas e workers.
- Dados reais de vendas, comissões, anúncios ou produtos.
- Componentes shadcn/ui formalizados.

## Segurança operacional

- Nenhum segredo foi adicionado ao Git.
- Nenhum projeto Supabase foi conectado ou alterado.
- Nenhuma migração foi aplicada.
- Nenhum deploy foi realizado.
- O projeto legado não foi alterado.
- O workflow de CI não realiza deploy.
- Nenhum dado demonstrativo é apresentado como dado real.
