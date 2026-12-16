# Estado do desenvolvimento

Atualizado em 2026-12-16.

## Entregue no repositório

- Repositório independente e documentação inicial.
- Configuração inicial Next.js/React/TypeScript e Tailwind v4.
- Catálogo tipado dos cinco marketplaces e matriz de capacidades planejadas versus validadas.
- Geração de conteúdo para afiliados limitada inicialmente à Shopee no catálogo de capacidades.
- Design system inicial documentado em `docs/DESIGN_SYSTEM.md`, seguindo a estrutura de brief do Open Design.
- Home responsiva com entrada para os dois hubs.
- Páginas iniciais de Seller e Afiliado com seleção de marketplace e estados honestos de integração em validação.
- Testes unitários do catálogo e testes E2E da navegação principal.
- GitHub Actions para typecheck, lint, testes unitários e build de produção.
- Exemplo de variáveis de ambiente sem segredos.

## Validação conhecida

- A primeira execução de CI confirmou instalação de dependências e TypeScript.
- ESLint falhou por incompatibilidade do adaptador FlatCompat com a configuração flat do Next.js 16.
- A configuração foi migrada para os presets flat nativos de `eslint-config-next`; a nova execução ainda precisa ser observada.
- Testes unitários, testes E2E e build ainda não têm resultado confirmado após as últimas alterações.

## Ainda não implementado

- Autenticação e autorização.
- Banco de dados e políticas RLS.
- Conexões oficiais com marketplaces.
- Assinaturas, créditos, filas e workers.
- Dados reais de vendas, comissões, anúncios ou produtos.
- Componentes shadcn/ui formalizados.

## Segurança operacional

- Nenhum segredo foi adicionado ao Git.
- Nenhum projeto Supabase foi conectado.
- Nenhum deploy foi realizado.
- O projeto legado não foi alterado.
- O workflow de CI não realiza deploy.
- Nenhum dado demonstrativo é apresentado como dado real.
