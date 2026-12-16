# Estado do desenvolvimento

Atualizado em 2026-12-16.

## Entregue no repositório

- Repositório independente e documentação inicial.
- Configuração inicial Next.js/React/TypeScript e Tailwind v4.
- Catálogo tipado dos cinco marketplaces e matriz de capacidades planejadas versus validadas.
- Geração de conteúdo para afiliados limitada inicialmente à Shopee no catálogo de capacidades.
- Design system próprio da Luminar documentado em docs/DESIGN_SYSTEM.md.
- Home responsiva com entrada para Seller e Afiliado.
- Prévia interativa de cadastro, login, recuperação, confirmação e onboarding.
- Plano ECC, arquitetura de informação, contrato de domínio e primeira tela responsiva do Garimpo Shopee.
- Navegação contextual do hub Afiliado para /affiliate/shopee/garimpo.
- Contrato TypeScript do Garimpo com origem verificável, horário, período de vendas, moeda de comissão e prontidão dos sinais.
- Testes unitários e E2E de navegação, estados do Garimpo e responsividade.
- Modelo de identidade única, workspaces, memberships, entitlements, conexões e ledger documentado.
- Migrações versionadas em supabase/migrations e teste pgTAP em supabase/tests/identity_workspace.test.sql (ainda não executado pelo CLI local).

## Infraestrutura

- Projeto Supabase novo: luminar-platform.
- Project ref: iyckoxyjjnsuaykcjzee.
- Região: sa-east-1 (São Paulo).
- PostgreSQL 17; status ACTIVE_HEALTHY.
- URL: https://iyckoxyjjnsuaykcjzee.supabase.co.
- Cotação confirmada na criação: US$ 0/mês.
- Seis migrações aplicadas e verificadas; três tabelas de aplicação criadas.
- RLS ativo nas três tabelas; grants mínimos verificados.
- provision_personal_workspace é SECURITY INVOKER e deriva o usuário de auth.uid().
- Teste transacional com dois usuários sintéticos confirmou idempotência e isolamento cross-workspace; transação revertida, banco sem usuários/dados de teste.
- Não foi possível alterar default privileges de supabase_admin; ver docs/DATABASE_BOOTSTRAP.md.

## Validação confirmada

- GitHub Actions run 49929318804 passou TypeScript, ESLint, testes unitários, build de produção, Chromium, testes E2E e upload das evidências para a UI Garimpo.
- O teste transacional direto no PostgreSQL passou para idempotência, leitura própria, isolamento cross-user e bloqueio de associação cross-workspace.
- O arquivo pgTAP está versionado, mas ainda não foi executado via Supabase CLI local.
- O PR continua draft e não foi mesclado.
- O fluxo de autenticação continua sendo uma prévia frontend; nenhum signup real criou usuário, sessão, e-mail ou workspace.

## Próxima etapa

- Fixar versões Supabase JS/SSR/CLI e gerar lockfile real.
- Configurar Supabase Auth com SSR/PKCE, confirmação de e-mail e recuperação.
- Ligar o signup verificado ao provisionamento idempotente de workspace.
- Configurar SMTP próprio antes de testar envio real fora do ambiente local.
- Executar pgTAP local e incorporar testes de banco à CI quando CLI/configuração estiverem fixadas.
- Rever default privileges de supabase_admin com o nível administrativo apropriado ou usar REVOKE/GRANT explícitos em cada migração.
- Finalizar retenção/exclusão e selecionar KMS/secret manager antes de guardar credenciais de marketplace.

## Ainda não implementado

- Autenticação real, sessão e autorização do frontend.
- Workspace provisionado automaticamente por signup/confirmation de Auth.
- Teams e políticas RLS para múltiplos membros.
- KMS/secret manager e credenciais marketplace cifradas.
- Conexões oficiais com marketplaces.
- Mapeamento real dos campos de vendas, comissão e concorrência da Shopee.
- Score, pesos, ranking e filtros operacionais do Garimpo.
- Busca e resultados com dados reais.
- Assinaturas, pagamentos, créditos, filas e workers.
- Componentes shadcn/ui formalizados.

## Segurança operacional

- Nenhum segredo foi adicionado ao Git.
- O projeto Supabase novo está criado e isolado do legado.
- Nenhum deploy foi realizado.
- O projeto legado não foi alterado.
- O workflow de CI não realiza deploy.
- Nenhum dado demonstrativo é apresentado como dado real.
