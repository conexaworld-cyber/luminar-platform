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
- Modelo de identidade única, workspaces, memberships, entitlements, conexões e ledger.
- Fluxo de cadastro, login, recuperação, confirmação de e-mail e onboarding especificado e documentado.
- Design contract da autenticação com referências, hierarquia, breakpoints, estados e critérios de aceitação.
- Prévia interativa das telas /register, /login, /forgot-password, /email-confirmation e /onboarding.
- Validação local de campos, confirmação de senha, aceite dos termos e seleção de ambiente.
- Navegação de cadastro e login disponível na página inicial.
- Testes Playwright cobrindo fluxos de conta, navegação, validação e viewport mobile.
- CI atualizado para executar Playwright com Chromium e guardar capturas como artefatos por sete dias.
- Threat model inicial e matriz de desenho RLS por tabela/operação.
 
## Validação conhecida

- GitHub Actions run 49899458276 passou instalação, TypeScript, ESLint, testes unitários e build para o commit documental anterior.
- A nova execução para a prévia de autenticação deve ser confirmada antes de marcar os testes de navegador e o build como aprovados.
- As capturas geradas no CI são evidência para revisão visual humana; não equivalem a uma inspeção visual concluída nesta etapa.
- A prévia de autenticação é apenas frontend: nenhum cadastro, login, sessão, e-mail, workspace ou assinatura é criado.
 
## Próxima etapa

- Revisar visualmente as capturas desktop/mobile e ajustar os pontos observados.
- Concluir ERD, retenção de dados e estratégia de armazenamento/rotação de tokens.
- Implementar Supabase Auth em projeto novo e independente, após validar documentação atual, configuração e política RLS.
- Criar migrações revisadas e testes de isolamento entre workspaces e hubs.
 
## Ainda não implementado

- Autenticação real, sessão e autorização.
- Banco de dados e políticas RLS.
- Conexões oficiais com marketplaces.
- Assinaturas, pagamentos, créditos, filas e workers.
- Dados reais de vendas, comissões, anúncios ou produtos.
- Componentes shadcn/ui formalizados.
 
## Segurança operacional

- Nenhum segredo foi adicionado ao Git.
- Nenhum projeto Supabase foi conectado ou alterado.
- Nenhum deploy foi realizado.
- O projeto legado não foi alterado.
- O workflow de CI não realiza deploy.
- Nenhum dado demonstrativo é apresentado como dado real.
