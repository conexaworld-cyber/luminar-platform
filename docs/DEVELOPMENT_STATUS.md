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
- Plano ECC, arquitetura de informação, contrato de domínio e primeira tela responsiva do Garimpo Shopee.
- Navegação contextual do hub Afiliado para /affiliate/shopee/garimpo.
- Contrato TypeScript de evidências do Garimpo com origem verificável, horário de observação, período de vendas, moeda de comissão e prontidão dos sinais.
- Testes unitários para sinais completos, parciais, ausentes e inválidos.
- Testes E2E de navegação, estados do Garimpo e responsividade.
- CI executa TypeScript, ESLint, testes unitários, build de produção e E2E no Chromium contra next start.
- Modelo de identidade única, workspaces, memberships, entitlements, conexões e ledger documentado.
- ERD lógico, constraints, índices e limites de schema documentados em docs/DATA_MODEL.md.
- ADRs para proteção de credenciais e provisionamento idempotente.
- Guardrails atuais de Supabase SSR, Data API, grants, RLS e CLI documentados.
- Threat model e matriz de RLS atualizados para o modelo lógico.

## Infraestrutura

- Projeto Supabase novo criado: luminar-platform.
- Project ref: iyckoxyjjnsuaykcjzee.
- Região: sa-east-1 (São Paulo).
- PostgreSQL 17; status ACTIVE_HEALTHY.
- URL: https://iyckoxyjjnsuaykcjzee.supabase.co.
- Cotação confirmada na criação: US$ 0/mês.
- Banco recém-criado, sem tabelas de aplicação public e sem migrações próprias da Luminar.
- Diagnósticos iniciais do Supabase: checks de segurança, performance e saúde completos; nenhum issue retornado.
- Nenhum segredo ou chave privilegiada foi colocado no Git.

## Validação confirmada

- GitHub Actions run 49923831190 passou instalação, TypeScript, ESLint, testes unitários, build de produção, instalação do Chromium, 12 testes E2E e upload das evidências.
- A última atualização documental foi iniciada na execução 49924182318; confirmar o resultado final antes de fechar essa alteração.
- O PR continua draft e não foi mesclado.
- O fluxo de autenticação permanece uma prévia frontend; nenhum usuário, sessão, e-mail ou workspace real é criado.

## Próxima etapa

- Validar a nova tela do Garimpo na CI atual.
- Finalizar retenção/exclusão de dados e selecionar KMS/secret manager.
- Preparar migrações locais, grants explícitos, RLS e testes pgTAP.
- Configurar Supabase Auth com SSR/PKCE, confirmação de e-mail, recuperação e provisionamento idempotente.
- Conectar o fluxo da interface às operações reais apenas após os testes de isolamento e segurança.

## Ainda não implementado

- Autenticação real, sessão e autorização.
- Tabelas, grants e políticas RLS da aplicação.
- KMS/secret manager e credenciais cifradas de marketplaces.
- Conexões oficiais com marketplaces.
- Mapeamento e disponibilidade dos campos reais de vendas, comissão e concorrência da Shopee.
- Score, pesos, ranking e filtros operacionais do Garimpo.
- Busca, resultados e detalhes do Garimpo com dados reais.
- Assinaturas, pagamentos, créditos, filas e workers.
- Dados reais de vendas, comissões, anúncios ou produtos.
- Componentes shadcn/ui formalizados.

## Segurança operacional

- Nenhum segredo foi adicionado ao Git.
- O projeto Supabase novo está criado e isolado do legado.
- Nenhuma migração de aplicação foi aplicada.
- Nenhum deploy foi realizado.
- O projeto legado não foi alterado.
- O workflow de CI não realiza deploy.
- Nenhum dado demonstrativo é apresentado como dado real.
