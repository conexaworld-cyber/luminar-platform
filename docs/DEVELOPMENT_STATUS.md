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
- Contrato TypeScript de evidências do Garimpo com origem, horário de observação e verificação de prontidão dos sinais; testes unitários adicionados.

## Validação confirmada

- GitHub Actions run 49915065250 passou instalação, TypeScript, ESLint, testes unitários, build de produção, instalação do Chromium, 12 testes E2E e upload das evidências.
- As capturas da execução aprovada foram inspecionadas em desktop e mobile.
- O PR continua draft e não foi mesclado.
- O código de autenticação continua sendo uma prévia local; nenhum usuário, sessão, e-mail ou workspace real é criado.

## Próxima etapa

- Validar a nova mudança pela CI do GitHub antes de considerar o contrato do Garimpo como aprovado.
- Revisar o desenho final de retenção/exclusão e selecionar o serviço KMS/secret manager.
- Confirmar o mapeamento real dos campos Shopee somente após acesso/documentação autorizados.
- Implementar a interface visual do Garimpo aplicando a referência Vallmax aprovada, sem redesenho.
- Criar um projeto Supabase novo e independente quando o usuário autorizar a organização e aceitar os custos aplicáveis.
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
