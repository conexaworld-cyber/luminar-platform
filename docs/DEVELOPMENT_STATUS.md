# Estado do desenvolvimento

Atualizado em 2026-12-18.

## Atualização Auth — sessão e navegação dos hubs

- Seller e Afiliado agora têm layouts explicitamente dinâmicos, evitando servir páginas de workspace estáticas quando o Auth for ativado.
- Com Auth ligado, os layouts de servidor dos hubs validam a sessão via `getUser()`, exigem usuário confirmado e aceite das versões legais atuais; sessão inválida expira localmente e redireciona ao login.
- A barra do workspace apresenta conta e ação Sair somente para uma sessão real. O logout revoga apenas a sessão do navegador atual (`scope: local`).
- Com Auth desligado, o modo de prévia continua público e exibe Entrar; não mostra conta ou ação de logout fictícia.
- Testes unitários e E2E adicionados para sessão, aceite legal, logout local, estado de prévia e mensagem de sessão encerrada. Auth/consentimento continuam desligados.



## Atualização Auth — e-mails e confirmação segura

- O domínio de envio `mail.shiqi.com.br` está verificado no Resend, região `sa-east-1`, envio habilitado; open/click tracking permanecem desligados.
- Criados templates HTML versionados para confirmação de cadastro e recuperação de senha em `supabase/templates/`.
- Criada rota dinâmica `/auth/email-link` para reduzir consumo antecipado de links de uso único por scanners de e-mail. Ela não segue nem consome o token ao carregar; exige clique explícito.
- A validação aceita apenas URL do endpoint `/auth/v1/verify` do projeto Supabase configurado e callback interno esperado: signup com comprovante legal assinado ou recovery para `/update-password`.
- Testes unitários cobrem domínios externos, destino adulterado, tipo incorreto, token ausente e ausência da configuração pública.
- SMTP/From, Site URL, Redirect URLs e templates ainda não foram aplicados no painel Supabase. Nenhum API key novo foi criado e nenhum e-mail real foi enviado.
- O ambiente de produção ainda não possui as três variáveis públicas do Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL`); as flags de Auth e consentimento seguem desligadas.

## Estado operacional atual

- Produção publicada em `https://luminar-platform-app.vercel.app`, deployment Vercel `dpl_HjLFrYUTKk9JLzoY9BZVe6DUr8mJ`, commit `0c1730835e3496935c2d0af4fefa9b267d5c3c4d`; deployment READY. Smoke test mais recente do catálogo: HTTP 200.
- PRs #4 a #9 foram mesclados, incluindo detalhes Seller, exportação/importação CSV e alinhamento do histórico de migrations. Quality #297/#298 e Database Tests #67/#68 foram aprovados para a sincronização da migration.
- O release gate do Garimpo segue fechado; Auth e consentimento legal seguem desligados até SMTP, documentos legais vigentes, configuração e testes exigidos.
- Catálogo Seller em produção: listagem, cadastro/edição server-side e detalhes do produto com anúncios por marketplace, sempre pelo workspace autenticado e RLS.
- Exportação CSV do catálogo está em produção: paginação, limite de 5.000 produtos, proteção contra fórmulas de planilha e filtros por nome/SKU/status aplicados no servidor.
- Importação CSV Seller: parser/preview, Server Action e RPC atômica/idempotente estão mesclados e publicados. A migration `20261218193423_add_atomic_seller_catalog_import.sql` está aplicada no Supabase hospedado e alinhada ao histórico Git. O botão permanece oculto e `LUMINAR_SELLER_CSV_IMPORT_RELEASED` permanece desligada até Auth/legal.
- `pgmq` ainda não está instalado no Supabase hospedado; não há worker de sincronização ativo. A seleção e configuração do KMS/secret manager continuam pendentes antes de armazenar tokens OAuth.
- Estratégia operacional de regressões, contratos, gates de CI, banco e deploy registrada em `docs/ENGINEERING_DELIVERY_STRATEGY.md`.


## Entregue no repositório

- Repositório independente e documentação inicial.
- Configuração inicial Next.js/React/TypeScript e Tailwind v4.
- Catálogo tipado dos cinco marketplaces e matriz de capacidades planejadas versus validadas.
- Geração de conteúdo para afiliados limitada inicialmente à Shopee no catálogo de capacidades.
- Design system próprio da Luminar documentado em docs/DESIGN_SYSTEM.md.
- Home responsiva com entrada para Seller e Afiliado.
- Plano ECC, arquitetura de informação, contrato de domínio e primeira tela responsiva do Garimpo Shopee.
- Navegação contextual do hub Afiliado para /affiliate/shopee/garimpo.
- Contrato TypeScript do Garimpo com origem verificável, horário, período de vendas, moeda de comissão e prontidão dos sinais.
- Testes unitários e E2E para Garimpo, responsividade e fluxos de conta em modo preview.
- Modelo de identidade única, workspaces, memberships, entitlements, conexões e ledger documentado.
- Migrações versionadas em supabase/migrations e teste pgTAP em supabase/tests/identity_workspace.test.sql.
- Supabase SSR/Auth server actions implementados atrás das flags LUMINAR_AUTH_ENABLED=false e LUMINAR_LEGAL_CONSENT_READY=false.
- Cliente server-side request-scoped, Proxy Next.js 16 com getClaims(), callback PKCE, allowlist de redirects, signup/login/recovery, alteração de senha e provisionamento pós-verificação.
- Lockfile npm gerado e commitado; CI utiliza npm ci.

## Infraestrutura

- Projeto Supabase novo: luminar-platform.
- Project ref: iyckoxyjjnsuaykcjzee.
- Região: sa-east-1 (São Paulo).
- PostgreSQL 17; status ACTIVE_HEALTHY.
- URL: https://iyckoxyjjnsuaykcjzee.supabase.co.
- Seis migrações aplicadas e verificadas; três tabelas de aplicação criadas.
- RLS ativo nas três tabelas; grants mínimos verificados.
- provision_personal_workspace é SECURITY INVOKER e deriva o usuário de auth.uid().
- Testes transacionais com dois usuários sintéticos confirmaram idempotência e isolamento cross-workspace; tudo revertido.
- Defaults do role postgres foram endurecidos; supabase_admin não pôde ser alterado pelo papel disponível.

## Validação confirmada

- CI 49929318804 passou a tela do Garimpo e seus E2E.
- CI 49931508559 passou instalação, typecheck, lint, unit, build, Chromium, E2E e evidências.
- CI 49932317632 passou com npm ci, typecheck, lint, unit, build, Chromium, E2E e evidências.
- CI 49933340999 passou com SSR/Auth server actions, Proxy Next.js 16, callback PKCE e redirect allowlist; npm ci, typecheck, lint, unit, build, Chromium, E2E e artefato browser.
- Testes transacionais PostgreSQL confirmaram idempotência e isolamento de dois usuários, com ROLLBACK.
- O teste pgTAP foi executado dentro de transação reversível via SQL tool; CLI local ainda não foi configurado.
- A autenticação hospedada permanece desabilitada pelas flags LUMINAR_AUTH_ENABLED=false e LUMINAR_LEGAL_CONSENT_READY=false; nenhum e-mail real foi enviado ou testado.
- Artefato de browser da CI 49933340999: https://github.com/conexaworld-cyber/luminar-platform/actions/runs/49933340999/artifacts/17061002310.
- PR continua draft e não foi mesclado.

## Próxima etapa

- Validar esta integração SSR/Auth pela CI e revisar o código.
- Configurar provider Email, Site URL e Redirect URLs exatas no painel Supabase.
- Configurar SMTP próprio e verificar o domínio de envio antes dos testes reais.
- Publicar Termos de Uso/Política de Privacidade e implementar registro persistente e versionado do consentimento legal.
- Somente então habilitar as duas flags e executar E2E reais com caixa de teste.
- Fixar o Supabase CLI e executar pgTAP localmente para CI.
- Finalizar retenção/exclusão e KMS/secret manager antes de guardar tokens marketplace.

## Ainda não implementado

- Habilitação real do Auth hospedado e envio de e-mails.
- Persistência auditável de aceitação de termos/privacidade.
- Perfil editável e gestão de dados da conta.
- Teams e políticas RLS para múltiplos membros.
- KMS/secret manager e credenciais marketplace cifradas.
- Conexões oficiais com marketplaces.
- Mapeamento real de vendas, comissão e concorrência da Shopee.
- Score, pesos, ranking e busca com dados reais do Garimpo.
- Assinaturas, pagamentos, créditos, filas e workers.
- Componentes shadcn/ui formalizados.

## Segurança operacional

- Nenhum segredo foi adicionado ao Git.
- O projeto Supabase novo está isolado do legado.
- Nenhum deploy foi realizado.
- O workflow de CI não realiza deploy.
- Nenhum dado demonstrativo é apresentado como dado real.


## Etapa legal concluída tecnicamente (Auth ainda bloqueado)

- Catálogo legal versionado com texto e SHA-256; duas minutas draft armazenadas, nenhuma publicada.
- Ledger legal append-only por usuário e versão.
- RLS e GRANTs verificados: authenticated apenas SELECT próprio; service_role SELECT/INSERT no servidor.
- Checkbox independente para aceitar Termos e reconhecer a Política; páginas de documento identificam as minutas como não vigentes.
- Comprovante HMAC ligado ao e-mail e às versões exatas; callback valida PKCE, confirmação e versões atuais antes do registro.
- Timestamp do signup deriva do comprovante assinado; revisão posterior usa horário de servidor.
- Testes unitários de assinatura, adulteração, email binding e expiração; E2E dos controles separados e páginas draft adicionados.
- Os textos ainda precisam de revisão jurídica e preenchimento de dados da entidade controladora. Flags de Auth continuam false; nenhum e-mail real foi enviado.
- SUPABASE_SECRET_KEY e LEGAL_CONSENT_SIGNING_SECRET não estão configuradas no repositório/runtime.


## Governança de privacidade e retenção — estado do incremento

- Privacy Center, exportação self-service inicial e fila administrativa de solicitações estão implementados no branch; a trilha de eventos de solicitações foi criada no banco conforme a migração operacional anterior.
- Console `/admin/retention` apresenta o inventário de dez categorias e a revisão jurídica mais recente. O histórico jurídico versionado e o arquivo de evidências de aceite continuam em migrações propostas no branch.
- A migração proposta `20261217020000_create_retention_operational_evidence_registry.sql` registra cinco comprovações por categoria, com responsável, referência de artefato, SHA-256, validade e validação administrativa independente.
- O relatório diferencia submissões, validações vigentes, pendências, rejeições e evidências vencidas. Só a última revisão validada e não expirada conta como comprovação operacional.
- Papéis administrativos separados: `privacy_operator`, `privacy_evidence_reviewer` e `privacy_legal_reviewer`, todos baseados em `app_metadata` server-managed. O revisor operacional não acessa a fila de solicitações de titulares.
- Runbook de concessão e revogação: `docs/PRIVACY_ADMIN_ROLE_PROVISIONING.md`. Nenhum claim foi atribuído.
- pgTAP do ledger operacional: 20/20 assertions, executadas em transação `BEGIN/ROLLBACK`. A tabela e a view foram removidas pelo rollback e não persistiram no banco live.
- CI Quality #128 passou integralmente. Quality #135 também passou: TypeScript, ESLint, testes unitários, build de produção, Chromium e E2E. Os arquivos de código, autorização e teste relevantes permanecem idênticos entre o commit executado e o HEAD atual; commits posteriores foram documentais.
- Supabase live verificado após o teste transacional: dez categorias de retenção presentes; zero aceites no ledger; tabela e view do registro operacional ausentes. As migrações de revisão jurídica, arquivo de aceite e registro operacional ainda não foram aplicadas.
- Auth permanece desabilitado; SMTP, redirects e secrets de produção não estão liberados. Não há eventos operacionais, aprovações jurídicas ou papéis provisionados.
- O registro é append-only para os papéis da aplicação, mas não é inviolável contra o administrador/superuser do projeto Supabase. WORM/ancoragem externa independente não faz parte deste incremento.
- Não foi feito deploy nem merge. PR #1 permanece draft e aberto.


## Incremento de produto — Garimpo integrado e Catálogo Seller

- Shell do workspace indica a seção ativa por chave de navegação, tanto no desktop quanto no menu móvel.
- A rota /affiliate/shopee/garimpo utiliza o shell comum do Luminar Afiliado; removido o cabeçalho independente duplicado.
- Criada a rota /seller/products e o primeiro módulo Catálogo de Produtos.
- Busca por nome/SKU, filtro por marketplace, filtro por status e limpeza de filtros implementados na camada client-side sobre uma função pura de domínio.
- Nenhum produto de demonstração é criado ou exibido. O estado vazio informa que não há marketplace conectado e que ainda não existem dados carregados.
- O modelo de filtragem foi isolado em src/lib/seller-catalog.ts, com testes unitários para busca e combinação de filtros.
- Testes E2E cobrem navegação entre o workspace e o catálogo, filtros, estados vazios e responsividade mobile.
- Open Design e plano ECC do Catálogo adicionados.
- Backend do catálogo, esquema canônico, RLS, conexão OAuth e importação por APIs oficiais permanecem pendentes e não fazem parte desta entrega.
- Nenhuma migração ou alteração no Supabase live; Auth permanece desabilitado. Sem merge ou deploy.


## Incremento — modelo canônico e integridade do Catálogo Seller

- ADR-0009 e migração branch-only para quatro tabelas: conexões marketplace (somente metadados seguros), produtos canônicos, anúncios por conexão e eventos de sincronização.
- FKs compostas mantêm relações dentro do workspace; índices únicos cobrem SKU por workspace, anúncio externo por conexão e idempotência por conexão.
- RLS de leitura por membership ativa; `authenticated` recebe somente SELECT; operações de escrita futuras devem validar autorização no servidor antes de usar credencial privilegiada.
- Histórico de sincronização bloqueia UPDATE/DELETE/TRUNCATE nos papéis de aplicação. Não foi implementada retenção/WORM externo.
- Contratos Zod e testes unitários adicionados. pgTAP com 48 assertions foi versionado, mas ainda não executado; workflow CI atual não inclui pgTAP.
- Corrigida a regra SQL de preço/moeda para exigir explicitamente moeda quando existe preço; precisão do contrato TypeScript alinhada a duas casas decimais.
- Migração não aplicada ao Supabase live; Auth off; nenhum conector ou segredo OAuth provisionado; sem merge/deploy.


## Validação do incremento Seller Catalog — resultado operacional

- Quality #161 concluiu TypeScript, ESLint, testes unitários e build de produção com sucesso; foi cancelada durante a instalação do Chromium. E2E e evidência de navegador não foram executados nesta tentativa.
- Quality #162 foi cancelada durante `npm ci`, antes dos checks estáticos.
- A branch contém os testes E2E do Catálogo Seller do incremento anterior, mas eles não foram reexecutados no HEAD deste incremento.
- pgTAP seller_catalog.test.sql: 57 assertions versionadas; ainda não executadas.
- Não declarar a fundação de banco como aplicada ou testada em ambiente Supabase. Migração segue branch-only.


## Incremento — automação de migrações e pgTAP em CI

- Criada configuração local supabase/config.jsonc com project_id isolado, PostgreSQL 17 e seeds desabilitados.
- Criada workflow separada .github/workflows/database-tests.yml. Aciona apenas quando supabase/** ou a própria workflow mudam em PR para main ou push para main.
- Supabase CLI instalada na versão exata 3.6.0. A Action setup-cli está pinada ao commit 689adcfb80d947100a1eab127289b97d1fb07b13 (v3.2.0).
- Execução planejada: stack local, supabase db reset para aplicar todas as migrações do zero, supabase test db para pgTAP, encerramento da stack.
- Workflow não recebe PAT, DB password, project ref hospedado e não executa comandos remotos. CLI v3 usa local por padrão; acesso remoto exige --remote.
- Atualizado .gitignore para ignorar estado local supabase/.temp e supabase/.branches.
- Auditoria estática dos arquivos SQL confirmou que o plano pgTAP corresponde à quantidade declarada em todos os oito arquivos. O teste seller_catalog passou de plano 48 incorreto para 57 assertions reconhecidas, incluindo as assertions em blocos DO.
- Corrigida a expressão SQL de preço/moeda que estava sem a aspa final do padrão regex.
- Configuração e workflow estão versionadas no branch. O primeiro resultado da execução automatizada ainda precisa ser observado; não afirmar que migrações/pgTAP passaram até a workflow concluir.
- Nada foi aplicado ao Supabase live; Auth continua desabilitado; sem merge ou deploy.
