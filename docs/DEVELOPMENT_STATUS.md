# Estado do desenvolvimento

Atualizado em 2026-12-16.

## Entregue no repositório

- Repositório independente e documentação inicial.
- Configuração inicial Next.js/React/TypeScript e Tailwind v4.
- Catálogo tipado dos cinco marketplaces e matriz de capacidades planejadas versus validadas.
- Geração de conteúdo para afiliados limitada inicialmente à Shopee no catálogo de capacidades.
- Design system inicial documentado em docs/DESIGN_SYSTEM.md, seguindo a estrutura de brief do Open Design.
- Home responsiva com entrada para os dois hubs.
- Páginas iniciais de Seller e Afiliado com seleção de marketplace e estados honestos de integração em validação.
- Testes unitários do catálogo e testes E2E da navegação principal.
- GitHub Actions para TypeScript, ESLint, testes unitários e build de produção.
- Modelo de identidade única, workspaces, memberships, entitlements, conexões e ledger em docs/IDENTITY_AND_ACCESS.md.
- Fluxo de autenticação e onboarding especificado em docs/AUTH_UX_FLOW.md.
- ADR 0002 registra a decisão de identidade e isolamento multi-tenant.
- Threat model inicial em docs/SECURITY_THREAT_MODEL.md.
- Matriz de desenho RLS por tabela e operação em docs/RLS_POLICY_MATRIX.md.

## Validação conhecida

- GitHub Actions run 49898668691 passou instalação, TypeScript, ESLint, testes unitários e build de produção.
- Uma nova execução foi disparada após os documentos de identidade; o resultado deve ser confirmado antes de considerar o head atual validado.
- Testes E2E estão configurados, mas ainda precisam de execução dedicada e não fazem parte do workflow de CI atual.
- Os documentos de identidade, segurança e RLS são especificações; não representam autenticação ou banco implementados.

## Próxima etapa

- Revisar ERD, estratégia de armazenamento/rotação de tokens e política de retenção.
- Projetar visualmente cadastro, login, recuperação e onboarding seguindo Open Design.
- Só então implementar autenticação e persistência em um projeto Supabase novo e independente, após validar documentação e plano de migração.
- Adicionar testes negativos de isolamento entre workspaces e entre hubs.

## Ainda não implementado

- Autenticação e autorização.
- Banco de dados e políticas RLS.
- Conexões oficiais com marketplaces.
- Assinaturas, créditos, filas e workers.
- Dados reais de vendas, comissões, anúncios ou produtos.
- Componentes shadcn/ui formalizados.

## Segurança operacional

- Nenhum segredo foi adicionado ao Git.
- Nenhum projeto Supabase foi conectado ou alterado.
- Nenhum deploy foi realizado.
- O projeto legado não foi alterado.
- O workflow de CI não realiza deploy.
- Nenhum dado demonstrativo é apresentado como dado real.
