# Estado do desenvolvimento

Atualizado em 2026-12-16.

## Entregue no repositório
- Repositório independente e documentação inicial.
- Configuração inicial Next.js/React/TypeScript e Tailwind v4.
- Página inicial estática apresentando os dois hubs.
- Catálogo tipado dos cinco marketplaces.
- Matriz explícita de capacidades planejadas, separando roadmap de integração validada.
- Geração de conteúdo para afiliados limitada inicialmente à Shopee no catálogo de capacidades.
- Workflow GitHub Actions para typecheck, lint, testes unitários e build em PRs e pushes para main.
- Configuração inicial para Vitest, Playwright e ESLint.
- Exemplo de variáveis de ambiente sem segredos.

## Ainda não validado
- Instalação das dependências no ambiente de desenvolvimento.
- Execução efetiva do workflow de qualidade.
- Build de produção, typecheck, lint e testes.
- Testes E2E com navegador Playwright.
- Configuração de componentes shadcn/ui.
- Integração com Supabase, filas, observabilidade e marketplaces.

## Segurança operacional
- Nenhum segredo foi adicionado ao Git.
- Nenhum projeto Supabase foi conectado.
- Nenhum deploy foi realizado.
- O projeto legado não foi alterado.
- O workflow de CI não realiza deploy.
