# Estado do desenvolvimento

Atualizado em 2026-12-19.

## Produção — referência atual

- Repositório: `conexaworld-cyber/luminar-platform`.
- `main` em `c15f8f33dce76ee23146a5434b05f405a21b727f`; deployment de produção verificado: `dpl_Btbfpi6CHQcvrpRydFgKoPJ2mkVK`, estado `READY`, ligado a esse SHA.
- Domínio canônico: `https://luminar-platform-app.vercel.app`.
- Supabase `luminar-platform` (`iyckoxyjjnsuaykcjzee`, região `sa-east-1`) não foi alterado por este incremento.

## Incremento em desenvolvimento — PR #20

- PR #20: https://github.com/conexaworld-cyber/luminar-platform/pull/20 — draft, aberta contra `main`, ainda não mesclada.
- Branch: `feat/affiliate-normalized-offer-contract-v2`.
- Inclui hardening do cliente Shopee Affiliate com validação runtime Zod, assinatura SHA-256, normalização de escalares e tratamento sanitizado de erros.
- Inclui score v1 explicável por métrica, com cobertura/confiança; cálculo e ordenação requerem `LUMINAR_AFFILIATE_OPPORTUNITY_SCORE_RELEASED=true`, desligada por padrão. A nota fica nula abaixo de 55% de cobertura.
- A busca continua bloqueada por `LUMINAR_AFFILIATE_SEARCH_RELEASED=false`; a UI não exibe campo/botão e informa que não inicia consulta nem consumo de créditos enquanto a flag estiver desligada.
- Inclui diagnóstico interno `/internal/shopee-diagnostics` somente em Vercel Preview, SSO-protected, com consulta de leitura limitada a um produto e retorno apenas de metadados sanitizados. A chamada real ainda não foi executada.
- Inclui contrato `NormalizedAffiliateOffer` e adapter Shopee para `productOfferV2`, com proveniência e valores brutos; moeda, escala da avaliação e contagem de afiliados não são presumidas.
- Inclui matriz documentada de disponibilidade Affiliate para Brasil: Amazon Creators API condicional, Mercado Livre sem API Affiliate pública verificada, SHEIN via nova plataforma sem API pública confirmada, AliExpress legacy Affiliate API documentada como deprecated.
- SSO Protection está habilitado para deployments não customizados. Git Fork Protection foi configurado para exigir autorização da equipe para PRs de forks. As variáveis sensíveis Shopee estão cadastradas, mas não foram lidas nem validadas por inspeção.
- Quality #340 passou no conjunto de funcionalidades integrado. Quality #341 está em execução para o HEAD `e93d7b35b807f8c6a65436c236c3973dfd003c06`: TypeScript, ESLint, testes unitários e build já passaram; instalação do Chromium/Playwright ainda estava em execução na última consulta.
- O check Vercel Preview não está produzindo novos builds por limite da cota do plano (`build-rate-limit`). Isso não afeta a produção; nenhum upgrade foi feito.
- Nenhuma chamada autenticada real à Shopee, merge, deploy de produção, migração Supabase remota ou abertura de release gate foi realizada.

## Bloqueios para liberação

- Confirmar no Open API Explorer autenticado o schema, semântica, moedas, escalas e janela temporal de métricas da Shopee antes de validar o ranking.
- Executar uma consulta live limitada a um produto em deployment Preview protegido após revisar o isolamento de segredos e a proteção de PRs de forks.
- Validar pesos/tetos do score com dados reais rotulados antes de recomendação comercial.
- Auth e consentimento seguem desligados até SMTP/redirects, documentos legais aprovados e testes reais de e-mail. Termos/Política continuam minutas.
- Não implementar scraping, endpoints não documentados ou usar Seller API como substituto de autorização Affiliate.

---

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

- Produção publicada em `https://luminar-platform-app.vercel.app`, deployment Vercel `dpl_24WJHJwRALnQKydphnrwaBtQv8zj`, commit `d6964d542bb239173fa4f9915c9a96ab8425f800`; deployment READY e smoke tests de `/auth/email-link` e `/seller/products` HTTP 200.
- PR #11 foi mesclada e publicada. Quality #301/#302 e Database Tests #69/#70 passaram; a CI de banco reconstrói o schema local inteiro e executa pgTAP com Supabase CLI 3.6.0 fixada.
- O release gate do Garimpo continua fechado; Auth e consentimento legal continuam desligados até SMTP, documentos legais vigentes, configuração hospedada e testes reais exigidos.
- Catálogo Seller em produção: listagem, cadastro/edição server-side e detalhes do produto com anúncios por marketplace, sempre pelo workspace autenticado e RLS. As operações de escrita usam RPCs que verificam a membership e os documentos legais dentro da mesma transação.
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

- Concluir a preparação operacional de Auth: inserir as três variáveis públicas ausentes no ambiente Production da Vercel e configurar provider Email, Site URL, Redirect URLs e SMTP no Supabase, somente com autorização operacional explícita.
- Submeter Termos de Uso e Política de Privacidade a revisão jurídica; publicar versões finais somente após aprovação e preenchimento dos dados da entidade controladora.
- Depois das configurações e da aprovação legal, executar signup, confirmação, recuperação e E2E reais com mailbox de teste; manter as flags desligadas até o aceite completo.
- Revisar a migration-base do Catálogo Seller em banco de desenvolvimento isolado; nenhuma aplicação remota faz parte desta etapa.
- Selecionar KMS/secret manager e concluir retenção/exclusão antes de armazenar tokens OAuth.
- Prosseguir com contratos e operações dos conectores oficiais, começando pela validação de escopos e elegibilidade da Shopee; manter publicação de buscas e ações externas atrás dos release gates.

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
- O deploy de produção é realizado pela integração Git da Vercel após merge autorizado; CI do GitHub valida qualidade e banco, sem executar deploy diretamente.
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



## Incremento — contrato Shopee Affiliate e ranking explicável v1 (branch em validação)

- O cliente server-only valida em runtime o envelope GraphQL e os campos usados pelo Garimpo com Zod; respostas incompatíveis falham fechadas.
- A assinatura SHA-256 é calculada sobre o JSON exato transmitido; credenciais permanecem no servidor. Falhas de rede/timeout e HTTP são normalizadas sem registrar segredos nem corpos de resposta.
- Testes unitários cobrem assinatura, credenciais ausentes, validação de entrada, timeout, HTTP/JSON/GraphQL inválidos, contrato de produto, escalares e geração de short link.
- Criado score determinístico v1 explicável por métrica, com cobertura/confiança. A resposta interna só calcula e ordena por score quando `LUMINAR_AFFILIATE_OPPORTUNITY_SCORE_RELEASED=true`; a flag permanece fechada por padrão.
- Heurística usa apenas comissão percentual, vendas reportadas (janela temporal não confirmada), avaliação e desconto; não infere moeda nem concorrência. Pesos e tetos ainda são hipóteses e não devem orientar recomendações visíveis antes de validação com dados reais.
- Nenhuma chamada live ou liberação do Garimpo foi realizada. O branch PR gerou automaticamente um preview Vercel `READY`; nenhum deploy de produção nem alteração no Supabase remoto foi executada.



## Incremento — diagnóstico interno de baixo volume

- Página /internal/shopee-diagnostics e rota POST vinculada somente ao ambiente VERCEL_ENV=preview; em produção e desenvolvimento local ficam indisponíveis.
- O projeto Vercel foi verificado com SSO Protection habilitado para todos os deployments fora de domínios customizados; o preview em vercel.app exige autenticação da equipe.
- A execução exige Origin same-origin, JSON pequeno e confirmação explícita; faz uma consulta de leitura com limite 1 e não usa rate limit nem créditos de workspace.
- O relatório expõe somente metadados técnicos (latência, contagem, paginação e nomes dos campos), nunca valores de produto, credenciais ou mensagem bruta do provedor.
- Testes cobrem ambiente bloqueado, origem externa, confirmação, payload grande, sucesso e erro sanitizado.
- Ainda não foi executada chamada real à Shopee; a ferramenta está pronta no preview para verificação autenticada controlada.


## Incremento dependente — contrato normalizado de ofertas

- Criada branch `feat/affiliate-normalized-offer-contract`, baseada na PR #18 ainda não mesclada.
- Introduz `NormalizedAffiliateOffer` e adapter Shopee para mapear `productOfferV2` com caminhos de origem e observação temporal.
- Preço/comissão não recebem moeda presumida; rating não recebe escala presumida; período de vendas é preservado como intervalo reportado, sem ser chamado de mensal; concorrência permanece explicitamente ausente na consulta atual.
- A Server Action inclui o contrato normalizado em cada resultado, preservando o fluxo atual de rate limit, reserva e settlement.
- Esta branch é empilhada sobre a PR #18 e não deve ser mesclada antes dela.


## Affiliate marketplace readiness review — 2026-12-19

- Added `docs/MULTIMARKETPLACE_AFFILIATE_AVAILABILITY.md` with official-source evidence and a realistic Brazil integration order.
- Amazon Brasil: target adapter is Creators API (OAuth 2.0), conditional on Associates enrollment, final approval and the published qualifying-sales requirement.
- Mercado Livre: official developer documentation states affiliate APIs are not currently available.
- SHEIN Brasil: old program is closed; new affiliate platform requires fresh registration. No public API reference for the new Brazil platform was verified.
- AliExpress: public legacy Affiliate API documentation is marked deprecated; replacement and app permissions remain unverified.
- The normalized offer contract now distinguishes `official_api`, `approved_partner_api` and `manual` source channels.


## Matriz operacional de conectores na interface

- O catálogo `src/lib/marketplaces.ts` agora mantém estados distintos `seller` e `affiliate` por marketplace.
- O Hub Overview apresenta status e próximo caminho conforme a disponibilidade brasileira verificada, sem inferir que uma API Seller habilita Affiliate ou vice-versa.
- Shopee Affiliate permanece em validação; Amazon exige elegibilidade da conta; Mercado Livre indica ausência de API pública Affiliate; SHEIN aponta para a central nativa; AliExpress aguarda confirmação de API substituta.
- Todos os cinco conectores Seller permanecem explicitamente não conectados e sujeitos à autorização própria.


## Decisão de escopo — lançamento Shopee first

- O primeiro lançamento da Luminar será focado exclusivamente em Shopee Afiliados e Shopee Vendedores.
- Mercado Livre, Amazon, SHEIN e AliExpress continuam no catálogo visual apenas como `Em breve`; seus caminhos Seller e Affiliate têm `launchAccess: "coming_soon"` e não mostram links de entrada.
- Shopee Seller permanece como primeiro canal Seller, mas a API oficial Seller ainda não está conectada. O catálogo central é a base interna; publicação, pedidos e sincronização exigem acesso/credenciais Shopee Seller oficiais.
- Shopee Affiliate permanece no escopo inicial, mas a busca oficial continua fechada até chamada real bem-sucedida e conferência do schema.
- O código de catálogo mantém o lançamento de Seller em Shopee-only; os demais canais não devem ser liberados por simples inclusão de credenciais sem teste e aprovação específica.


## Pesquisa de projetos open source — 2026-12-19

- Adicionado `docs/OPEN_SOURCE_PROJECT_RESEARCH.md`, com 45 finalistas selecionados de mais de 100 candidatos/resultados brutos de pesquisas GitHub.
- A lista diferencia integração, biblioteca, referência e itens a evitar/deferir, com alertas de licença (MIT, Apache, GPL/AGPL, SUL, Elastic e licenças comerciais).
- Prioridade imediata: validar Shopee Seller/Open Platform SDKs e mock contra documentação oficial, avaliar Sharp e manter importação atual. Media/AI/search/workflow extras ficam para depois de dados e uso real.
- Nenhum projeto adicional foi instalado como consequência desta pesquisa.
