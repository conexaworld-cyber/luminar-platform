# Testes de banco de dados

### 2026-12-22 — Estúdio: limites transacionais de geração (PR #23)

- Base validada `7ebcadbe36ee840e8328d09f7a84c9750b5b88a2`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51048050874) 647 unitários, 10 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51048050870) 594 pgTAP, 11 Storage, 13 recovery RPC, MP4 e contenção administrativa; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51048050861); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7949439858).
- Proposta rollback-only: tabela privada `generation_capacity` RLS sem grants diretos, configuração técnica inicial global 8, workspace 4, usuário 3 (conta global entre workspaces; imagens e vídeos compartilham slots). Não são quotas de assinatura, preços nem capacidade demonstrada. Claim autorizado bloqueia e atualiza a linha singleton antes de contar os jobs ativos, transação curta sem I/O; atualização MVCC impede snapshot antigo de admitir concorrência indevida. Índices parciais de workspace/usuário no conjunto ativo. Ausência de configuração ou saturação retorna null, mantém job reservado sem token e sem mudar preço, reserva, saldo ou quota. Revisão, sessão, membership, entitlement, legal e gate continuam obrigatórios.
- Ocupação é derivada dos jobs com claim em dispatching, reconciliation_required, capture_pending e release_pending; expiração ou evidência ainda não liquidada não devolve slot. Apenas terminal libera capacidade; release_pending sem claim não ocupa. Limites reduzidos não cancelam ocupação existente. pgTAP verifica usuário que muda workspace, distintos usuários no mesmo workspace, progresso de outro tenant, ausência de política, retenção de slot após expiração e prova, retomada após liquidação. CI com dois usuários e dois workspaces Auth reais descartáveis disputa a última vaga global em duas conexões; o perdedor deve ficar reservado, sem despacho/alteração de saldo.
- O singleton é conservador e serializa claims curtos; ainda não há fairness de listagem para evitar fila bloqueada por tenants saturados, limites por assinatura, scheduler, benchmark de escala ou migração para produção. Próximo: paginação justa e capacidade/limites por plano após aprovação, testes de carga, interface. Sem API paga, GPU, DB remoto, Garimpo, merge ou deploy. Gates do novo SHA pendentes.

### 2026-12-22 — Estúdio: recuperação administrativa auditada (PR #23)

- Base validada `13c494187eb04dcc5c8a3903bd95a1b417c225a1`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51041814552) 647 unitários, 10 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51041814812) 571 pgTAP, 11 Storage, 13 recovery RPC, pipeline MP4 e contenção distribuída; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51041814400); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7948460645).
- Proposta privada rollback-only de reset de slot órfão, invoker exclusivamente sessão/role PostgreSQL postgres; nenhum RPC público, grant service_role ou app. Exige gate pausado, fingerprint SHA-256 do slot exato, UUID de incidente, digest de evidência e horário de encerramento atestado entre aquisição e operação. A transação bloqueia a mesma linha da conclusão normal, registra incidente append-only (sem token), fecha o slot sem reabrir gate, preserva cursor, contador de falhas e cooldown mínimo de 60s. Replay exato não altera estado; conflito/stale não libera outro slot. Histórico protegido contra alteração acidental, não contra proprietário de schema.
- `docs/MEDIA_RECOVERY_INCIDENT_RUNBOOK.md`: confirmar interrupção efetiva de todos os candidatos antes de reset; evidência externa e aprovação humana são requisitos operacionais, não verificadas automaticamente pelo SQL. Sem prova de encerramento, manter bloqueado. Antes de produção, identidade administrativa individual/segregação de aprovação, armazenamento externo de evidências e revisão.
- pgTAP e duas conexões owner concorrentes testam acesso negado, evidência/horário inválidos, gate fechado, histórico append-only, replay, exclusão de token antigo, cursor e créditos intactos. Sem scheduler, provider POST, UI, Garimpo, catálogo comercial, migração remota, merge ou deploy. Próximo: admissão de geração por workspace/usuário com limites conservadores, coordenação e carga. Gates do novo SHA pendentes.

### 2026-12-22 — Estúdio: admissão distribuída de recuperação (PR #23)

- Base validada `9609af0cc1cbff2be5056107666edc95638739fe`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51040097630) 631 unitários, 10 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51040097600) 548 pgTAP, 11 Storage, 13 recovery RPC e MP4 integrado; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51040097607); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7948189708).
- Proposta rollback-only `media_recovery_admission.sql`: slot global singleton desabilitado por padrão, schema privado/RLS sem grants de tabela, RPCs trusted-only invoker/definer. UPDATE condicional serializa aquisição, token UUID novo, cursor persistido, conclusão somente pelo token atual (CAS) com avanço estrito, cooldown e backoff de 5s/página, 60s/varredura, 30–300s/falha. Sem takeover por timeout, mesmo após dias, nem reset público; falha/perda de resposta/crash pode manter slot ocupado até revisão operacional. É um limite global conservador de um worker por página, não dimensionamento para milhões de usuários.
- `media-recovery-distributed.ts` compõe o batch existente com admissão distribuída, no máximo 3 jobs sequenciais, 60s de orçamento de admissão; para na resposta incerta sem replay/novo token, retém cursor quando lista falha e não expõe chaves. RPC adapter fixo server-only. Testes unitários, pgTAP, contenção simultânea por conexões PostgreSQL independentes e REST real descartável com usuário autenticado negado. Nenhuma ativação de scheduler, provider POST, DB remoto, UI, Garimpo, catálogo comercial, merge ou deploy.
- Próximo: recuperação administrativa auditada de slot órfão (verificar worker efetivamente encerrado, sem liberar automaticamente), admissão de geração por workspace/usuário e capacidade global ajustável, particionamento e benchmark de carga antes de ativação. Gates do novo SHA pendentes.

### 2026-12-22 — Estúdio: pipeline MP4 ponta a ponta sem API paga (PR #23)

- Base validada `9739cd1bb8a61994ffb8f94b61bff204205e705b`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51033517560) 623 unitários (15 novos), 9 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51033517574) 548 pgTAP, 11 Storage, 13 RPC; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51033517726); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7947162137).
- Novo gate local `media-video-pipeline-ci.test.ts`, integrado a `supabase/ci/media-job-concurrency.mjs` e workflow Database Tests: três jobs de vídeo com Auth/workspace/reserva/claim reais apenas no Supabase descartável. RPC begin/bind reais, submit e GET/CDN Grok/fal sintéticos injetados, FFmpeg CPU para MP4 432×768 8s e fixture inválida 2s, inspeção/decoder real, aprovação de direitos/conteúdo simulada restrita aos hashes das fixtures. Storage privado real com readback/digest/registry, negação público/anon, prova/CAS e liquidação real; perda simulada de resposta da prova após commit e replay sem novo polling/captura. O vídeo curto não recebe ativo nem captura; sua reserva continua retida, sem estorno/fallback automático. Métricas locais de bytes/tempo não representam latência do motor. Preços 10 créditos são exclusivamente fixtures sem relação com catálogo comercial.
- Sem API externa, chave real, GPU, moderação real, dado de usuário, alteração de schema/produção, UI, merge ou deploy. CI usa a stack isolada e descarta todos os dados; não executar contra ambiente hospedado. Próximo: experiência de preview do Estúdio e entrega privada com autorização/UX, mantendo gates fechados e geração paga desativada. Gates do novo SHA pendentes.

### 2026-12-21 — Estúdio: recuperação persistida via RPC (PR #23)

- Base validada `6141639f0af68879933a890f0300f7d41db68b82`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50938883981) 527 unitários + 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50938883942) 534 pgTAP + 11 Storage; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50938884206); [evidências](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7932259424).
- Proposta rollback-only `media_generation_recovery.sql`: snapshot privado por chave, leitura consistente de job/dispatch, lista de 1–100 chaves com cursor exclusivo (só pendentes ou com request ID conhecido). Jobs sem request ID ficam retidos; terminais apenas por chave conhecida para replay do recibo. Funções públicas invoker e internas definer com search_path vazio, grants explícitos apenas service_role; nenhum grant de tabela novo.
- Adaptador server-only `media-recovery-rpc.ts`: endpoints fixos, credencial server-side, validação de cursor/revisão, sem redirect/cache/retry; coordenador existente valida snapshot e confirma liquidação.
- Cobertura pgTAP e testes API reais na stack descartável: negar leitura a anon/titular/terceiro, registrar prova e descartar resposta, preservar pares concorrentes de captura/estorno, perder resposta após estorno real e confirmar terminais por replay; saldo/ledger/dispatch conferidos. Provedor e inspeção sintéticos. Gates deste incremento pendentes até conclusão no SHA e registro de evidência no PR.
- Garimpo piloto permanece congelado, sem mudança visual, preço, duração atual de 8s no repo, geração paga, worker/scheduler ativo, migração hospedada, merge ou deploy de produção. Próximo: decoder/política real, teste gratuito/sintético do motor, reconciliar duração de vídeo, modelos e custos antes de ativar.

**Storage privado de mídia • 21/12/2026 · PR #23:** adaptador server-only `src/lib/affiliate/media-private-storage.ts` deriva caminho de contexto/manifest duráveis, reconsulta claim/job, exige bucket privado, POST sem upsert, readback autenticado com limite por stream, MIME e SHA-256 dos bytes, registra metadados somente após leitura íntegra, permite replay idêntico e não oferece URL pública, overwrite ou delete. Proposta `media_generation_storage.sql` adiciona políticas restritivas de bucket/objeto para anon/authenticated (sem impacto nos demais buckets); criação por API apenas em CI descartável. Testes de integração usam PNG sintético, API real Storage/Auth/REST, dois writes simultâneos, negação público/anon/titular/terceiro e prova do verificador antes de liquidar. Provedor/decoder/moderação continuam simulados; service_role permanece confiável e pode bypassar RLS, não autorizar uso desse adaptador por browser. Sem objeto/bucket hospedado, migração remota, geração real, URL pública, preço ou merge. Próximo: recuperação automatizada, retenção/garbage collection, decoder/política e teste de ComfyUI isolado.

**Validação do código `43f3bd6772fd669c4c377e235ff2767cf77c1a87` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50727601980) aprovado (518 pgTAP, 30 novos; Auth/REST/Chromium e contenção real de dois novos pares, exatamente uma intenção autorizada e um ativo registrado; captura/estorno preservados); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50727602068) aprovado (374 unitários, 46 E2E, tipos/build, lint 0 erros/2 avisos); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50727602051) aprovado em runner temporário; [preview READY](https://luminar-platform-50he3vmqg-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. ECC via CI; revisão de escopo sem credenciais ou dependências novas, sem scanner dedicado/advisors local/medição de cobertura nesta etapa. PR #23 aberta. Nenhum bucket, objeto real, provedor, migração hospedada, cobrança ou merge. Próximo: armazenamento privado via API Storage em CI isolado, upload sem upsert + readback e vínculo de evidência, testes de acesso cruzado; depois reconciliação e ComfyUI.

**Registro privado de despacho e ativo • 21/12/2026 · PR #23:** proposta `media_generation_registry.sql` acrescenta intenção única antes de envio (true apenas na criação; replay nunca autoriza reenvio), associação imutável de provider/request após resposta ou reconciliação, contexto do verificador derivado do job e registro único de metadados do ativo com caminho derivado de workspace/titular/job/hash. RPCs trusted-only, schema privado, RLS, sem grants diretos; captura agora exige ativo registrado no mesmo job e despacho associado; ausência/cancelamento não conflita silenciosamente com ativo. Recuperação por claim consulta metadados após perda de confirmação; concorrência real de intenção/registro em CI. Somente proposta rollback em Supabase descartável; sem bucket, upload, URL pública, worker/provider real, moderação ou cobrança. Metadata não comprova bytes existentes: próxima etapa é storage privado via API com upload não-upsert, readback e decoder/política, depois reconciliação automática e biblioteca. Sem mudança visual/produção. Nenhum código externo importado.

**Validação do código `177272d9cbee44a8d06a581d58d58bdff914ce73` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50724164106) aprovado (488 pgTAP, 29 novos; regressão Auth/CRUD/favoritos aprovada; dois novos pares de transações simultâneas de captura e release, uma movimentação de cada tipo, saldo/ledger consistentes); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50724164130) aprovado (338 unitários, 46 E2E, lint 0 erros/2 avisos, tipos/build); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50724164139) aprovado no runner. [Preview READY](https://luminar-platform-pktekyw8d-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. PR #23 aberta; provas sintéticas, não houve chamadas externas, migração hospedada, valor real ou merge. Próximo: verificação real de recibos e arquivos privados, integração de eventos/reconciliação, biblioteca; gate e provedor desativados até autorização. A liquidação SQL não atesta existência de ativo nem autentica callback; não expor entrada confiável diretamente.

**Liquidação de mídia vinculada ao job • 21/12/2026 · PR #23:** proposta `media_generation_settlement.sql` registra referência privada de evidência, evento, claim, revisão e digest, impede reuso/confusão e exige saída privada referenciada para capture_pending ou evidência definitiva de ausência/cancelamento para release_pending. SQL valida vínculo e replay, não autentica callback nem comprova conteúdo externo; somente futuro verificador confiável poderá enviar provas reais. O settle trusted-only deduz ação, reserva, valor e workspace; lock do job e reserva, reutiliza o ledger e atualiza estado terminal atomicamente, replay confirma recibo. Revoga RPC de liquidação solta apenas dentro da proposta isolada. Timeout sem prova não liquida. Cancelamento antes do despacho permite release sem prova externa. 29 novas assertions pgTAP e disputa de captura/estorno em dois pares de conexões reais. Nenhum provider, arquivo real, cobrança, migração hospedada ou UI. Próximo: verificador de resultados e callbacks, recuperação de estados pendentes, storage privado e biblioteca; revisar retenção e escolher provedor/custo antes de ativar.

**Validação do código `69ff847c84ba1381ddb18382cd8b75b582bd762d` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50723330517) aprovado (459 pgTAP, 15 novos; regressão Auth/CRUD/favoritos aprovada; 3 pares de solicitações com contenção real de locks e 1 par de claims simultâneos, apenas 1 aquisição, quota/saldo/ledger invariantes, expiração sem redespacho e gate fechado bloqueia despacho); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50723331607) aprovado (338 unitários, 46 E2E, lint 0 erros/2 avisos, tipos/build); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50723330445) aprovado no runner. [Preview READY](https://luminar-platform-mrrnl2wy2-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. PR #23 aberta; nenhum worker externo, migração hospedada, preço ativo hospedado, provider, liquidação ou merge. Próximo: captura/estorno vinculados à reserva/job e provas verificáveis do resultado, integração de estado e reconciliação; revisar retenção e gerar migração local somente posteriormente.

**Fila durável e concorrência de mídia • 21/12/2026 · PR #23:** a linha privada reserved criada junto à reserva é a fila transacional (sem gravação extra). Claim trusted-only por chave/revisão, valida sessão original/membership/entitlement/aceites/gate/preço/quota e reserva original; entrega token e lease de 5 minutos escolhida provisoriamente. Apenas um claim, sem redespacho após expiração: estado reconciliation_required mantém reserva. Se elegibilidade revogada antes do claim, vai a release_pending sem despacho/estorno automático. 15 novas assertions pgTAP e teste CI com duas conexões independentes comprovando espera simultânea em locks para duplicata, conflito de payload, disputa de saldo e claim. Propostas apenas em banco descartável; nenhum worker externo, liquidação, geração, custo ou migração hospedados. Próximo: fluxo de captura/estorno ligado ao job e comprovação de resultado, tratamento de callbacks e recuperação de pendências; depois biblioteca e provedor.

**Validação do código `b218024a201ada727cb33b19c19c371d4fe21f31` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50722311261) aprovado (444 pgTAP, 35 novos; regressão Auth/CRUD/favoritos aprovada); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50722311214) aprovado (338 unitários, 46 E2E, lint sem erros/2 avisos, tipos/build); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50722311191) aprovado no runner. [Preview READY](https://luminar-platform-4h1c2z47u-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. PR #23 aberta; SQL proposta revertida, nenhuma migração hospedada, preço, gate, worker, aquisição ou merge. Próximo: teste simultâneo real, fila durável/claim, liquidação vinculada e revisão de retenção antes de gerar migração via CLI; não usar serviço pago nem alterar banco hospedado.

**Jobs de mídia e reserva atômica • 21/12/2026 · PR #23:** proposta SQL `supabase/proposals/media_generation_jobs.sql` + 35 assertions pgTAP em transação revertida, sem migração. Tabela privada, gate desligado, entrada trusted-only com sessão/titular/membership gravável, entitlement/aceites atuais, preço e quota ativos. Lock do entitlement serializa criação por workspace; identidade e fingerprint iguais ao contrato TypeScript. Job, reserva, ledger e quota confirmados ou revertidos juntos; replay não cobra novamente, conflito não adota reserva órfã. A proposta revoga reserva solta autenticada apenas dentro do teste. Não há UI, worker, captura/estorno vinculados ao job, armazenamento de mídia ou acesso hospedado. Próximo: testar simultaneidade real e completar outbox/claim e liquidação; revisar retenção e gerar migração via CLI fixada somente depois. Links Shopee seguem pausados.

**Proposta de onboarding Shopee:** a CI monta `supabase/proposals/shopee_affiliate_enrollment.sql` e seu teste em uma transação pgTAP revertida, nunca em migrations. 32 assertions novas abrangem acesso trusted-only, sessão/titularidade, atomicidade de vínculo e Vault, contas isoladas e quota sintética independente de créditos. Nenhum acesso ao Supabase hospedado.

## Objetivo

Os testes de PostgreSQL são executados em uma workflow separada dos checks de frontend. Cada execução cria uma stack Supabase local e descartável, aplica todas as migrações commitadas e roda os testes pgTAP em supabase/tests.

Nenhuma credencial do Supabase hospedado é necessária. O projeto local usa o identificador luminar-platform-ci, PostgreSQL 17 e não tem arquivo de vínculo com o projeto remoto.

## Ferramentas fixadas

- Supabase CLI: 3.6.0.
- GitHub Action supabase/setup-cli: release v3.2.0, fixada ao commit 689adcfb80d947100a1eab127289b97d1fb07b13.
- PostgreSQL local: major version 17, alinhada ao projeto hospedado.

A CLI v3 direciona comandos de banco para a stack local por padrão; comandos remotos exigem --remote. Esta workflow não executa comandos remotos, não contém PAT, senha de banco ou ref do projeto hospedado.

## Execução local

Pré-requisitos: Docker Engine compatível com Docker Compose e Supabase CLI 3.6.0.

```bash
supabase --version
supabase start
supabase db reset
supabase test db
supabase stop --no-backup
```

supabase db reset recria o banco local a partir das migrações versionadas. supabase test db executa os arquivos SQL em supabase/tests; cada arquivo é executado em transação e revertido pelo runner.

## GitHub Actions

Workflow: .github/workflows/database-tests.yml.

Ela é acionada quando arquivos em supabase/** ou a própria workflow de banco mudam em um PR para main ou em push para main. Assim, mudanças de frontend que não afetam o banco não precisam iniciar containers Supabase.

Etapas:
1. Checkout do branch.
2. Instalação da CLI em versão exata e verificação da versão efetiva.
3. Inicialização da stack Supabase local.
4. Reset do banco para aplicar todas as migrações do zero.
5. Execução de pgTAP.
6. Encerramento da stack mesmo em caso de falha.

## Limites atuais

- A workflow testa migrações e testes SQL em banco local, não o schema do Supabase hospedado.
- Ela não realiza deploy, db push --remote, link, migração remota ou alteração de projeto hospedado.
- Se o bootstrap de uma migração falhar, a execução para antes do pgTAP; a saída da etapa mostra a migração responsável.
- A CLI e a Action estão pinadas; futuras atualizações devem ser intencionais e acompanhadas de validação.

## Referências oficiais

- Supabase: Testes com CLI e pgTAP — https://supabase.com/docs/guides/local-development/cli/testing-and-linting
- Supabase: Testing overview e CI — https://supabase.com/docs/guides/local-development/testing/overview
- Supabase: migração para CLI v3 — https://supabase.com/docs/guides/local-development/cli/migrating-to-v3
- Supabase setup-cli — https://github.com/supabase/setup-cli

## Integração Seller com sessão real

Após pgTAP, a CI executa supabase/ci/seller-session.mjs na stack descartável luminar-platform-ci. A API precisa estar em loopback na porta 54321. Somente a preparação de dados sintéticos usa psql no contêiner local. A criação de contas, o login e as operações de produto passam por Auth e PostgREST. O teste usa duas contas e exige que o segundo usuário não veja ou edite os dados do primeiro. A etapa final descarta a stack inclusive quando houver falha. Não usar ambientes hospedados.


## Propostas bloqueadas por retenção

A proposta de favoritos Shopee permanece fora de `supabase/migrations`. A CI concatena `supabase/proposals/affiliate_favorites.sql` e o arquivo de teste numa transação pgTAP que termina com rollback. As tabelas e funções não sobrevivem ao teste; nenhuma configuração remota é usada. Antes de uma migração efetiva, revisar retenção/condições Shopee, remoção de memberships (FK RESTRICT provisória), aplicar o gerador CLI no banco local e validar novamente, incluindo chamadas PostgREST concorrentes. Não aplicar a proposta diretamente ao banco hospedado.


### Sessões simultâneas e interface dos favoritos

Depois de pgTAP e do CRUD Seller via REST, `supabase/ci/seller-session.mjs` confirma a proposta ainda ausente, aplica o SQL apenas no contêiner local verificado e solicita reload do schema PostgREST. Usa duas contas sintéticas e duas sessões distintas da primeira; verifica concorrência do mesmo ID e 23 gravações simultâneas, limite, isolamento entre membros/workspaces, remoção e ausência de créditos. O mesmo navegador local autenticado testa listagem, reload e remoção. A stack é eliminada pela etapa final `supabase stop --no-backup`, inclusive em falhas. O gate de UI exige contexto CI descartável e loopback, jamais Vercel. Não usar esse script em ambientes hospedados.
