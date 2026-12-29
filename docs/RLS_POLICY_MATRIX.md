# Tenant Row-Level Security Policy Matrix

### 2026-12-29 — Estúdio: identidade fal pré-despacho (PR #34, proposta)

| Objeto privado | RLS / acesso | Regra |
| --- | --- | --- |
| pilot_fal_dispatch_identities | RLS, nenhum grant anon/authenticated/service_role | Um manifesto imutável por alocação, hash único, claim hash e tempos de grant |
| record_pilot_fal_dispatch_identity / load_pilot_fal_dispatch_identity | SECURITY INVOKER, current_user/session_user postgres, nenhum RPC público | Registro pré-consumo com lock job; leitura exige referência vigente e consumo dentro da janela, com comprovante de despacho |

Somente proposta descartável; retenção, purga, rotação, criptografia e revisão de acesso real pendentes.

### 2026-12-29 — Estúdio: custódia de faturamento fal (PR #34, proposta)

| Objeto privado | RLS / acesso | Regra |
| --- | --- | --- |
| pilot_fal_billing_captures | RLS, nenhum grant anon/authenticated/service_role | Um envelope por autorização, FK read_id, bytes e hashes exatos; remoção lógica somente por ciclo auditado |
| record_pilot_fal_billing_capture / load_pilot_fal_billing_capture | SECURITY INVOKER, exclusivamente postgres, nenhum RPC público | Registro exige contexto vigente, hash/limites/identidade/cadeia; leitura histórica por referência exata |

Somente banco descartável. Custódia não autentica fonte; retenção/purga, criptografia/cópias/logs e revisão de acesso real pendentes.


### 2026-12-29 — Estúdio: vínculo de leitura financeira fal (PR #34, proposta)

| Objeto privado | RLS / acesso | Regra |
| --- | --- | --- |
| pilot_fal_billing_scope_bindings | RLS, nenhum grant anon/authenticated/service_role | Um escopo e identidade exata por job, append-only |
| pilot_fal_billing_read_authorizations | RLS, nenhum grant anon/authenticated/service_role | FK escopo/job, autorização independente com janela e validade, append-only |
| pilot_fal_dispatch_binding / prepare_pilot_fal_billing_read / load_pilot_fal_billing_read | SECURITY INVOKER, postgres exclusivamente, nenhum RPC público | Verifica dono, projeto, grant consumido, request e recibo/conciliação; load revalida contexto e prazo, sem efeito no ledger |

Escopo e aprovação são atestações, não autenticação externa. CI em banco descartável; nenhuma instalação hospedada.


### 2026-12-22 — Estúdio: duas entregas em voo por conta (PR #23)

- Base validada `0534c7edd1fb5209fa007c1f004f8dc4822d3e59`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51153118581) 693 unitários, 10 decoder, 50 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51153118242) 724 pgTAP, HTTP 200/429/404 e 500 contas; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51153118201); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7965378200).
- Proposta rollback-only/service-only: duas vagas de entrega de aplicação por UUID de conta, tokens aleatórios gerados exclusivamente no servidor, schema privado RLS e CAS de liberação por conta/token. Sem fila/lock global, sem TTL/takeover por idade. JWT de usuário e descritor próprio antes de obter vaga; orçamento de bytes continua independente e só é consumido depois da admissão. Falha antes de entregar libera vaga confirmada; stream em fatias de 64 KiB libera ao drenar/cancelar; revalidação antes da entrega dos bytes. 429 no-store/Retry-After 5 para vaga ocupada, 404 alheio. Sem créditos. Resposta ambígua ou processo morto pode deixar vaga órfã; recuperação administrativa com atestação ainda pendente, não liberar por tempo. Não mede recebimento da última parcela pelo cliente nem memória global, pois Next/proxy/rede podem bufferizar; arquivo completo segue verificado em memória antes de entrega. Limite técnico experimental, não de assinatura.
- Testes previstos: EOF/cancelamento/falhas, cota não consumida quando ocupado, ACL e CAS, navegação autenticada real, 500 vagas distintas, B progride durante lock A e terceiro A rejeitado. Gates pendentes no novo SHA. Não há migration hospedada, API paga, GPU, merge ou deploy.
- Próximo: evidência de recuperação de vaga órfã (pausa/atestação/auditoria), benchmark sintético de memória/transferência e retenção; filtro completo e wake independente.


### 2026-12-22 — Estúdio: orçamento de downloads por conta (PR #23)

- Base validada `613b7359184cc31d46f6f99905c2182e5494a6a2`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51151230418), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51151230654) 704 pgTAP, E2E real local da biblioteca e 500 contas sintéticas; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51151230433); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7965090806).
- Proposta rollback-only: uma linha privada RLS por UUID de conta (todos os workspaces daquela conta), janela técnica de 60s a partir da primeira admissão, máximo provisório de 12 pedidos e 100 MiB de bytes registrados; cada arquivo mantém 10/50 MiB. JWT e asset próprio capturado verificados antes de incrementar; tamanho vem do registry, não de entrada. Lock curto exclusivo da conta, nenhuma trava durante Storage, nenhum débito, sem retry ou devolução automática de cota. 429 no-store/Retry-After 60 somente para asset autorizado; 404 uniforme para alheio/indisponível; HEAD não consome. Listagem não usa orçamento. Não é limite de plano, SLA, velocidade de banda nem número máximo estrito de downloads em voo; janela pode permitir rajada entre fronteiras. Ver [ADR](./ADR-MEDIA-LIBRARY-DOWNLOAD-BUDGET.md).
- Testes previstos: ACL/RLS, cota de bytes e pedidos, reset por conta, ausência de débito, HTTP autenticado 200/429 sob contenção, 404 alheio, 500 linhas independentes (10 conexões) e B admitido enquanto A tem lock. Gates pendentes no novo SHA. Gate local descartável, sem alteração hospedada, API paga, GPU, merge ou deploy.
- Próximo: benchmark sintético de capacidade de entrega/memória e limites em voo sem dependência global; política de retenção, filtro de histórico completo e transporte de wake independente.


### 2026-12-22 — Estúdio: biblioteca privada e entrega autorizada (PR #23)

- Base validada `cc75c1f8b3bd9e4dd0fb6740289b2422f5d4e3c5`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51100772729) 666 unitários, 10 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51100772762) 689 pgTAP, 500 claims/tokens; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51100772767); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7957591039).
- Proposta rollback-only: schema privado separado para funções de leitura, wrappers invoker authenticated-only sem grants diretos ao registry nem Storage. Sessão atual válida, usuário confirmado, membership ativa, role autorizada, entitlement Affiliate e aceites legais atuais; política provisória de acesso à biblioteca, inclusive para ex-assinantes (a decidir). Escopo workspace e UUID de conta; mesmo workspace não autoriza mídia alheia. Somente job succeeded + outcome do asset + reserva captured e ledger coerentes, sem creditar/cobrar na leitura. Listagem keyset reversa por data/UUID, até 50; descritor próprio sem caminho/segredos/URL de provider.
- Adaptador server-only consulta descritor com JWT do usuário antes e depois de ler bytes pelo servidor, verifica bucket privado, caminho derivado, MIME, tamanho máximo e SHA-256; entrega attachment no-store/nosniff. Sem URL assinada, rota pública, preview UI, streaming ou cache. Revogação durante I/O é reavaliada, bytes já entregues não podem ser revogados; memória limitada por arquivo (10 MiB imagem, 50 MiB vídeo), capacidade de downloads reais ainda não demonstrada.
- Testes negativos de escopo, sessão, role, captura pendente, cursor, conteúdo corrompido, bucket público e revogação; CI usa JWT real e Storage local com PNG sintético. Gates deste incremento pendentes. Sem API paga, GPU, migration hospedada, merge ou deploy.
- Próximo: UI de biblioteca e rota autenticada de download com rate/bandwidth e avaliação de UX; transporte autenticado de wake em ambiente descartável. Não conceder acesso comercial antes de revisar retenção, revogação, capacidade, custo e regras legais.


### 2026-12-22 — Estúdio: exclusão dos modos de recuperação (PR #23)

- Base validada `b3876a880923ffdd9da3db8b240d06d0a4aa6faa`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51094563619) 659 unitários, 10 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51094563621) 669 pgTAP e 500 contas sintéticas; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51094563606); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7956727047).
- Proposta rollback-only: política privada inicialmente disabled, modos legacy ou account mutuamente exclusivos. Owner SQL em READ COMMITTED muda via compare-and-set e disabled intermediário; só abre após todos os tokens de recuperação drenados. Aquisições usam lock compartilhado compatível entre contas, sem lock durante I/O. Listas e snapshots do modo incompatível falham explicitamente; conclusão de token existente continua possível após fechamento. Nenhuma dependência no caminho normal de geração/entrega; sem reenvio de provider.
- Antes de mudar de modo, parar e confirmar encerramento dos runtimes do modo anterior, inclusive rotinas antigas sem lease: a política não revoga contexto previamente lido nem cancela I/O externo. Nenhum modo ativo, scheduler, API paga, migração remota, merge ou deploy autorizado. Gates deste incremento pendentes no SHA da PR.
- Próximo: wake/agendamento durável e isolado por conta, somente simulação; entrega/biblioteca privada, evidência externa de incidentes e capacidade real dos providers.


### 2026-12-22 — Estúdio: incidentes de recuperação por conta (PR #23)

- Base validada `ef237593b0e798d21e7af1e118931d14a15f7690`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51060393992) 659 unitários, 10 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51060394030) 644 pgTAP, 500 eventos duráveis, perda de resposta e não reentrega após claim aprovados; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51060394035); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7956454293).
- Proposta rollback-only: provisionamento idempotente de lane por UUID apenas pelo owner SQL, começa desabilitada, não promove nem sobrescreve. Incidente administrativo por conta registra UUID do incidente/conta, digest do token e da evidência, responsável de banco, horários e cursor preservado, RLS e histórico append-only. Uma linha de conta é bloqueada, nunca todas. Exige pausa e atestação de encerramento efetivo, sem takeover por idade, sem wrapper REST e sem role de serviço/browser. Replay exato idempotente; conflito ou token alheio rejeitados; preserva backoff maior e gate fechado. Sem estado de job, preço, crédito ou ledger alterado, sem reenvio de provider.
- Testes incluem autorização, pausa, escopo, imutabilidade, replay, concorrência de dois administradores do mesmo incidente com 498 lanes restantes intactas e conclusão independente de outra conta. Gates deste incremento pendentes.
- Próximo: exclusão mútua entre modo legado e conta, instância de agendamento/wake confiável (somente simulação até liberação), entrega/biblioteca privadas, auditoria operacional externa e capacidade real de providers. Atestação é humana e não prova término por si só. Sem API paga, GPU, migração remota, merge ou deploy.


### 2026-12-22 — Estúdio: fonte durável de eventos por conta (PR #23)

- Base validada `5a4d48aff430f74a759ed70180be024733e8d396`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51057708972) 655 unitários, 10 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51057708936) 638 pgTAP, 500 claims, recovery lanes e recibos sintéticos; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51057708939); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7951020184).
- O próprio job reserved, persistido atomicamente com a reserva, é a origem durável. RPC service-only toma até 10 eventos de vídeo de uma conta por `FOR UPDATE SKIP LOCKED` e persiste intervalo provisório de redelivery de 30s. Se resposta/wake se perder enquanto reserved, o mesmo evento reaparece; se já claimed nunca reentra por expiração do intervalo. Nenhum claim, token, preço, saldo ou ledger muda na entrega. Autorização/intent/CAS continuam no dispatcher; sem reenvio a provider, sem FIFO global. Descoberta read-only por UUID com keyset para reparar wakes perdidos, sem autoridade de envio/lock global; deve fan-out, não esperar conclusão de contas.
- Tick explícito confiável por conta toma até 3 eventos, valida escopo/página inteira e despacha concorrentemente dentro da conta, retorna somente contagens; sem timer, rota ativa, adapter de submit real ou scheduler registrado. Testes de perda de resposta, permissões, exclusão de imagens, duplicidade, 500 ticks simulados e 500 eventos no DB descartável; gates do incremento pendentes.
- Próximo: integrar wake e agendamento reais somente após revisão de segurança/infra, incidente por conta e exclusão mútua do modo legado; entrega/biblioteca privada, limites reais de provedores. Ainda não há SLA, inferência real ou ativação. Sem API paga, GPU, migração hospedada, merge ou deploy.


### 2026-12-22 — Estúdio: despachante de vídeo por evento e conta (PR #23)

- Base validada `1c2f8a46f162f0d5d428378f42167a9929c60d30`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51055347365) 649 unitários, 10 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51055347161) 634 pgTAP e 500 tokens de recuperação simultaneamente ativos; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51055347258), [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7950656525).
- Candidato dormente: evento estrito com UUID de conta, chave e revisão 1 oriundas de job persistido confiável. Claim de vídeo específico por conta (não aceita imagem) reutiliza autorização/entitlement/ledger/gate e CAS; RPCs service-only para claim/intenção/binding, provider canônico vinculado à ação. Validação redundante do escopo do claim; sem envio após resposta incerta, intent existente ou falha de binding; sem fallback pago automático, recibo exposto ou fila global. Adapter de DB não possui submit HTTP de provider, nem registro runtime.
- Testes: 500 eventos mockados com uma submissão mantida em voo enquanto 499 concluem; SQL descartável adota claim por conta para 500 jobs, registra intents e recibos sintéticos únicos em 10 conexões, rejeita conta/motor incorretos, concorrência duplicada e papel browser; créditos reservados sem débito. Dados e recibos artificiais apenas no CI, não resultados reais. Gates do incremento pendentes.
- Próximo: fonte confiável de evento durável e agendamento, recuperação de incidente por conta, provisão e exclusão mútua do legado; entrega e biblioteca privadas, capacidade real dos fornecedores antes de ativação. Imagens não entram no dispatcher de vídeo. Nenhuma API paga, GPU, migration hospedada, merge ou deploy de produção.


### 2026-12-22 — Estúdio: recuperação isolada por conta (PR #23)

- Base validada `8dcbdd964433bbb5cb6c8e8f52252ab0c6a1c757`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51052783795), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51052783891), [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51052783812); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7950259948). 500 claims ativos de contas distintas comprovados no DB descartável.
- Proposta rollback-only: lane privada por UUID de Auth, habilitação explícita pelo owner (desligada por padrão), token opaco durável, cursor e cooldown independentes. Sem singleton no caminho novo; sem takeover automático se resposta perdida. RPCs service-only com RLS, ACL e filtros de conta nas páginas e snapshots; a worker composition usa a conta do evento/job persistido, não dados do browser. Liquidação preserva CAS, verificações de prova e reserva original. Legado global continua dormente; não executar ambos para os mesmos jobs.
- Testes novos: isolamento de listagem/snapshot, rejeição de token cruzado, cooldown e cursor separados, 500 lanes duráveis em 10 conexões do DB descartável e 500 ticks mockados com um usuário suspenso enquanto os 499 restantes terminam. Não representam 500 inferências ou SLA. Nenhuma API paga, GPU, migração remota, deploy ou merge. Gates desse incremento pendentes.
- Próximo: provisão e recuperação de incidente por conta com trilha auditável, dispatcher por evento/job confiável, controle de ativação mutuamente exclusivo do legado, agendamento e entrega privada, testes de carga e capacidade de provedores antes de produção.


### 2026-12-22 — Estúdio: independência entre contas (decisão explícita do usuário, PR #23)

- Base validada `8e7ffa2c110169c0cddc61da1cf56c0e03110f35`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51050337140), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51050337601) 616 pgTAP, [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51050337101); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7949847338). O usuário rejeitou explicitamente o limite global de 8 e a espera entre contas. Esta decisão substitui o piloto anterior: nenhuma fila global de capacidade, nenhum limite de workspace que bloqueie contas distintas.
- Proposta rollback-only removendo global_limit/workspace_limit e a escrita singleton do claim; política somente leitura com allowance provisória de 3 por conta (não plano comercial), fence UUID individual por usuário em RLS sem grants diretos, atualização MVCC apenas na conta autora. Ocupação conta jobs ativos da própria conta, independentemente de workspace; jobs incertos não liberam a vaga da própria conta. Índice parcial e novo RPC trusted-only `list_ready_shopee_media_jobs_for_user` permitem seleção por conta sem global FIFO; fonte da identidade deve ser job/contexto autenticado confiável. Autorizações, preço, créditos e CAS existentes permanecem.
- pgTAP substitui expectativas de bloqueio compartilhado; CI segura o lock da conta A enquanto a conta B deve adquirir e confirmar sem aguardar A, e testa 500 identidades sintéticas com uma geração admitida e ainda ativa por conta em 10 conexões independentes, sem saída/POST externo, sem débito real. Este teste mede estado concorrente durável em DB, NÃO inferências simultâneas de provedor, latência, 500 conexões reais ou SLA.
- Próximo: transformar recuperação/polling/entrega normal em coordenação por conta, sem singleton global; atual recovery global permanece dormente, não pode ser o caminho normal em produção. Dispatcher e interface independentes, quotas reais Grok/fal, capacidade contratada e teste de carga autorizado antes de garantir 500 inícios instantâneos. Nenhuma API paga, GPU, migração remota, merge ou deploy. Gates do novo SHA pendentes.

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

**Storage privado de mídia • 21/12/2026 · PR #23:** adaptador server-only `src/lib/affiliate/media-private-storage.ts` deriva caminho de contexto/manifest duráveis, reconsulta claim/job, exige bucket privado, POST sem upsert, readback autenticado com limite por stream, MIME e SHA-256 dos bytes, registra metadados somente após leitura íntegra, permite replay idêntico e não oferece URL pública, overwrite ou delete. Proposta `media_generation_storage.sql` adiciona políticas restritivas de bucket/objeto para anon/authenticated (sem impacto nos demais buckets); criação por API apenas em CI descartável. Testes de integração usam PNG sintético, API real Storage/Auth/REST, dois writes simultâneos, negação público/anon/titular/terceiro e prova do verificador antes de liquidar. Provedor/decoder/moderação continuam simulados; service_role permanece confiável e pode bypassar RLS, não autorizar uso desse adaptador por browser. Sem objeto/bucket hospedado, migração remota, geração real, URL pública, preço ou merge. Próximo: recuperação automatizada, retenção/garbage collection, decoder/política e teste de ComfyUI isolado.

**Registro privado de despacho e ativo • 21/12/2026 · PR #23:** proposta `media_generation_registry.sql` acrescenta intenção única antes de envio (true apenas na criação; replay nunca autoriza reenvio), associação imutável de provider/request após resposta ou reconciliação, contexto do verificador derivado do job e registro único de metadados do ativo com caminho derivado de workspace/titular/job/hash. RPCs trusted-only, schema privado, RLS, sem grants diretos; captura agora exige ativo registrado no mesmo job e despacho associado; ausência/cancelamento não conflita silenciosamente com ativo. Recuperação por claim consulta metadados após perda de confirmação; concorrência real de intenção/registro em CI. Somente proposta rollback em Supabase descartável; sem bucket, upload, URL pública, worker/provider real, moderação ou cobrança. Metadata não comprova bytes existentes: próxima etapa é storage privado via API com upload não-upsert, readback e decoder/política, depois reconciliação automática e biblioteca. Sem mudança visual/produção. Nenhum código externo importado.

**Liquidação de mídia vinculada ao job • 21/12/2026 · PR #23:** proposta `media_generation_settlement.sql` registra referência privada de evidência, evento, claim, revisão e digest, impede reuso/confusão e exige saída privada referenciada para capture_pending ou evidência definitiva de ausência/cancelamento para release_pending. SQL valida vínculo e replay, não autentica callback nem comprova conteúdo externo; somente futuro verificador confiável poderá enviar provas reais. O settle trusted-only deduz ação, reserva, valor e workspace; lock do job e reserva, reutiliza o ledger e atualiza estado terminal atomicamente, replay confirma recibo. Revoga RPC de liquidação solta apenas dentro da proposta isolada. Timeout sem prova não liquida. Cancelamento antes do despacho permite release sem prova externa. 29 novas assertions pgTAP e disputa de captura/estorno em dois pares de conexões reais. Nenhum provider, arquivo real, cobrança, migração hospedada ou UI. Próximo: verificador de resultados e callbacks, recuperação de estados pendentes, storage privado e biblioteca; revisar retenção e escolher provedor/custo antes de ativar.

**Fila durável e concorrência de mídia • 21/12/2026 · PR #23:** a linha privada reserved criada junto à reserva é a fila transacional (sem gravação extra). Claim trusted-only por chave/revisão, valida sessão original/membership/entitlement/aceites/gate/preço/quota e reserva original; entrega token e lease de 5 minutos escolhida provisoriamente. Apenas um claim, sem redespacho após expiração: estado reconciliation_required mantém reserva. Se elegibilidade revogada antes do claim, vai a release_pending sem despacho/estorno automático. 15 novas assertions pgTAP e teste CI com duas conexões independentes comprovando espera simultânea em locks para duplicata, conflito de payload, disputa de saldo e claim. Propostas apenas em banco descartável; nenhum worker externo, liquidação, geração, custo ou migração hospedados. Próximo: fluxo de captura/estorno ligado ao job e comprovação de resultado, tratamento de callbacks e recuperação de pendências; depois biblioteca e provedor.

**Jobs de mídia e reserva atômica • 21/12/2026 · PR #23:** proposta SQL `supabase/proposals/media_generation_jobs.sql` + 35 assertions pgTAP em transação revertida, sem migração. Tabela privada, gate desligado, entrada trusted-only com sessão/titular/membership gravável, entitlement/aceites atuais, preço e quota ativos. Lock do entitlement serializa criação por workspace; identidade e fingerprint iguais ao contrato TypeScript. Job, reserva, ledger e quota confirmados ou revertidos juntos; replay não cobra novamente, conflito não adota reserva órfã. A proposta revoga reserva solta autenticada apenas dentro do teste. Não há UI, worker, captura/estorno vinculados ao job, armazenamento de mídia ou acesso hospedado. Próximo: testar simultaneidade real e completar outbox/claim e liquidação; revisar retenção e gerar migração via CLI fixada somente depois. Links Shopee seguem pausados.

Status: aplicado parcialmente. Identity/workspace baseline está no Supabase live. Catálogo Seller, entitlements e grants de marketplace estão em migrations de branch/PR, ainda não aplicadas ao banco hospedado.

## Two independent controls

PostgreSQL grants decide whether a role can reach a table/function. RLS decides which rows that role can access. Both must be intentionally configured for every object exposed through the Data API. A policy does not remove an overly broad GRANT.

- Exposed tenant tables: enable RLS and grant only required operations.
- Signed-out users: no tenant access; revoke anon grants unless a route is explicitly public.
- private schema: do not expose through Data API and do not grant to anon/authenticated.
- Never treat TO authenticated alone as authorization.

## Implemented first-release policies

| Table | RLS | authenticated grants | Effective row policy |
|---|---:|---|---|
| public.profiles | Enabled | SELECT, INSERT, UPDATE | Own user row only |
| public.workspaces | Enabled | SELECT, INSERT | Own personal workspace; creator must equal auth.uid() |
| public.workspace_members | Enabled | SELECT, INSERT | Own membership row; owner insertion only into own personal workspace |

Additional verified restrictions:
- anon has no SELECT/INSERT on these three tables.
- authenticated has no DELETE/TRUNCATE on these tables.
- authenticated has no UPDATE on workspaces or workspace_members.
- provision_personal_workspace(text,text) is SECURITY INVOKER; EXECUTE only for authenticated.
- Function resolves identity using auth.uid(); caller cannot supply user_id/workspace_id/role.
- starting_hub is a preference only and never creates a hub entitlement.

### First-release limitation

The workspace SELECT policy intentionally checks created_by + workspace_type = personal and does not consult workspace_members. The original membership-based SELECT predicate and membership INSERT policy formed recursive RLS evaluation. This was corrected before accepting the migration set. Team-workspace reads require a new reviewed policy/helper design; do not broaden the current predicate informally.

## Per-table policy matrix

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| profiles | Own user row (implemented) | Own row (implemented) | Own editable profile fields only (implemented) | No direct client delete |
| workspaces | Own personal workspace (implemented) | Personal workspace created by auth.uid() (implemented) | None in first release | None in first release |
| workspace_members | Own membership row (implemented) | Own active owner membership for own personal workspace (implemented) | None in first release | None in first release |
| private.hub_subscriptions | No direct access; private schema has no USAGE for API roles | Future billing RPC only | Future billing RPC only | No direct access; owner-controlled retention only |
| workspace_hub_entitlements | Active workspace members under RLS; safe plan/access metadata only | Backend only | Backend only | No direct client delete |
| marketplace_connections | Workspace members or designated integration managers; only safe metadata | Validated OAuth callback/backend only | Backend only for status and connection metadata | Server disconnect workflow only |
| marketplace_connection_grants | Workspace owners/admins or integration managers | Backend only | Backend only | Backend only |
| private.integration_credentials | No Data API access; backend worker only | Backend worker only | Backend worker only | Backend revocation/retention process |
| workspace_hub_credit_accounts | Active workspace members under RLS | Backend only | Backend transaction only | No direct delete |
| workspace_hub_credit_reservations | Active workspace members under RLS | Backend reservation RPC only | Backend settlement RPC only | No direct delete |
| workspace_hub_credit_ledger | Active workspace members under RLS | Backend append only | Never update | Never delete ledger entries |
| workspace_hub_action_prices | No browser visibility | Backend configuration only | Backend configuration only | No direct delete |
| audit_events | Owner/admin with audit permission; minimize fields | Backend only | Never update | Retention process only |

## Canonical predicates

For current personal workspaces:
- profile ownership: auth.uid() = profiles.id.
- workspace ownership: auth.uid() = workspaces.created_by and workspace_type = personal.
- membership visibility: auth.uid() = workspace_members.user_id.
- initial owner insertion: auth.uid() = workspace_members.user_id, role = owner, status = active, and workspace belongs to auth.uid().

For future team-owned resources, access requires an active membership in the row's workspace. A SECURITY INVOKER subquery may recurse when policy dependencies form a cycle. Map the policy dependency graph before querying another table from USING/WITH CHECK.

## Required policies and constraints

- INSERT: use WITH CHECK to bind rows to auth.uid() or an authorized workspace; personal workspace bootstrap may create only a personal workspace owned by auth.uid().
- UPDATE: require both USING and WITH CHECK; UPDATE also requires a corresponding SELECT policy.
- DELETE: avoid direct client delete for financial, audit, membership and connection records.
- Hub resources: membership alone is insufficient; every protected action checks its own hub entitlement server-side.
- Marketplace resources: connection active + exact connection grant + valid workspace membership are required.
- Views: use security_invoker where supported or keep them in an unexposed schema with grants revoked.
- Functions: explicitly control EXECUTE; PostgreSQL may grant EXECUTE to PUBLIC by default.
- No broad service_role use in application request paths.

## Negative test matrix

- [x] User A can read their own profile and personal workspace.
- [x] User B cannot read User A profile or workspace.
- [x] Repeated provisioning returns the same personal workspace and one owner membership.
- [x] User B cannot insert a membership into User A workspace.
- [x] Anonymous grant absence verified for initial identity tables.
- [ ] Cross-workspace SELECT/INSERT/UPDATE/DELETE tests for every future tenant table.
- [ ] Seller-only/Affiliate-only/both entitlement isolation.
- [ ] Workspace owner/admin/member team operations.
- [ ] Browser roles cannot read credentials or execute privileged functions.

## Test tooling

- A rollback-only two-user SQL transaction passed against the new database; no test rows remained.
- A pgTAP file is versioned at supabase/tests/identity_workspace.test.sql.
- CLI pgTAP execution has not yet been run. Pin the CLI and validate locally before adding it as a CI gate.
- See docs/DATABASE_BOOTSTRAP.md for the applied migration history and verified grants.

## Implementation gate

Every new table needs explicit grants, RLS and positive/negative pgTAP tests. Future team membership logic must be designed before expanding first-release policies.


## Legal document and acknowledgement tables

| Table | RLS | anon | authenticated | service_role |
|---|---:|---|---|---|
| public.legal_document_versions | Enabled | SELECT current published only | SELECT current published only | administrative |
| public.user_legal_acceptances | Enabled | None | SELECT own rows only | SELECT/INSERT only |

The ledger's authenticated INSERT policy and GRANT were removed. The earlier user-callable recording RPC was dropped. The only write path is a server-only helper after PKCE/email verification and HMAC validation. The helper verifies the existing rows after an idempotent insert. authenticated has no UPDATE/DELETE/TRUNCATE; service_role has no UPDATE/DELETE/TRUNCATE. The HMAC proof contains no email in clear text and is limited to 24 hours.

The two current rows in legal_document_versions are drafts; therefore they are not visible through the Data API and cannot be accepted as current documents. Do not change a draft to published until the legal text is completed and approved.


## Incremento versionado — Catálogo Seller (não aplicado ao banco live)

| Tabela | RLS proposto | authenticated | service_role | Observação |
|---|---:|---|---|---|
| marketplace_connections | Enabled | SELECT somente se membership ativa | SELECT/INSERT/UPDATE | Sem tokens ou segredos OAuth |
| seller_products | Enabled | SELECT somente se membership ativa | SELECT/INSERT/UPDATE | Produto canônico do workspace |
| seller_marketplace_listings | Enabled | SELECT somente se membership ativa | SELECT/INSERT/UPDATE | FKs compostas vinculam produto e conexão do mesmo workspace |
| seller_catalog_sync_events | Enabled | SELECT somente se membership ativa | SELECT/INSERT | Append-only por grants e triggers; sem UPDATE/DELETE/TRUNCATE |

As quatro tabelas estão apenas na migração de branch `20261217030000_create_seller_catalog_core.sql`; não existem no Supabase live. A policy consulta `workspace_members` por `workspace_id`, `auth.uid()` e `status = active`, sem consultar `workspaces`, para evitar ciclo de RLS. O browser não tem grants de escrita. Antes de qualquer operação via `service_role`, o backend deve validar sessão, membership, entitlement Seller e conexão/capacidade exata. Testes pgTAP versionados em `supabase/tests/seller_catalog.test.sql`, ainda não executados.


## Incremento de branch — entitlements e grants de marketplace

| Objeto | RLS | Browser roles | Backend confiável |
|---|---:|---|---|
| private.hub_subscriptions | Enabled | Sem USAGE ou grants diretos | Sem USAGE ou grants diretos; acesso futuro por RPC SECURITY DEFINER |
| public.workspace_hub_entitlements | Enabled | SELECT seguro sob RLS de membership; sem DML | SELECT/INSERT/UPDATE, sem DELETE/TRUNCATE |
| public.marketplace_connection_grants | Enabled | Sem grants diretos; função booleana restrita | SELECT/INSERT/UPDATE, sem DELETE/TRUNCATE |

- has_active_hub_entitlement só retorna booleano depois de verificar auth.uid(), membership ativa, status e janela efetiva do hub.
- has_marketplace_connection_capability exige entitlement do hub, conexão ativa e grant exato não revogado para workspace + conexão + hub + capability.
- Os helpers SECURITY DEFINER usam search_path vazio e EXECUTE apenas para authenticated; tabelas sensíveis não são expostas por SELECT ao browser.
- O helper server-only também aplica o papel da membership: analyst pode ler, mas não executar operações de escrita.
- pgTAP cobre isolamento de hubs/workspaces, expiração, suspensão, grants revogados, conexão inativa e privilégios das tabelas/funções.

Esses objetos permanecem somente na PR/branch; não foram aplicados ao Supabase live.


## Crédito, reserva e liquidação

- As carteiras e o ledger são os objetos canônicos workspace_hub_credit_accounts, workspace_hub_credit_reservations e workspace_hub_credit_ledger já versionados na main.
- workspace_hub_action_prices é server-owned e não é exposta ao browser; reserve_hub_action_credits calcula o custo no banco e reserva atomicamente.
- settle_hub_action_credit_reservation é executável somente por service_role. O ledger permanece append-only.
- Nenhuma migration paralela de carteira ou novo catálogo de custos é criado por esta PR.


A reserva não aceita quantidade de créditos do cliente. O PostgreSQL calcula o valor a partir de `hub_operation_credit_costs`, catálogo server-managed que começa vazio. Operações sem custo configurado são bloqueadas.


| hub_operation_credit_costs | Enabled | Sem SELECT/INSERT/UPDATE | SELECT/INSERT/UPDATE, sem DELETE/TRUNCATE |
| settle_hub_credit_reservation | N/A | Sem EXECUTE | EXECUTE apenas para service_role |


## Favoritos Garimpo — proposta isolada (não aplicada)

`public.affiliate_favorites`: SELECT somente para o próprio `auth.uid()` com membership ativa e papel owner/admin/member, conta confirmada não anônima, aceite legal vigente e entitlement Affiliate ativo. Sem SELECT anon ou escrita direta para authenticated/service_role. RPC pública invoker `set_shopee_affiliate_favorite` chama função definer em schema interno não exposto, revalida identidade, locks e autorização, e só altera registros próprios. Limite por 20 slots únicos no banco. Sem uso de carteiras. Validação rollback-only; não representa uma tabela existente no ambiente hospedado.


### Recuperação de entrega privada — Sprint de Retomada

Recuperação de entrega privada (proposta): pausa e retomada por revisão somente pelo dono do banco, incidente atestado com digests e histórico append-only, liberação da vaga exata sem bloquear outras contas; sem TTL, sem RPC administrativo público, sem créditos. Validação isolada prevista em pgTAP e corrida de duas conexões com 500 contas sintéticas. Ver ADR-MEDIA-LIBRARY-DOWNLOAD-BUDGET.md. Capacidade real, retenção e comprovação de término seguem pendentes.

### Aprovação de associação fal — proposta isolada

`luminar_media_internal.pilot_fal_account_approvals`: RLS habilitada, sem policies/grants para anon/authenticated/service_role, sem Data API; funções SECURITY INVOKER com search_path vazio e current/session_user=postgres; FK por job ao registro de identidade e digest único. UPDATE/DELETE/TRUNCATE bloqueados na proposta descartável; replay idêntico somente antes do consumo local. Lookup requer referência e autorização financeira ainda vigente, sem efeito em grant ou ledger. Hash do identificador externo não é anonimização. Retenção/purga/revogação devem ser definidas antes da migração real.

### Revogação da aprovação fal — proposta isolada

`luminar_media_internal.pilot_fal_account_revocations`: PK/FK por job de aprovação, RLS sem policy e ACL revogada de anon/authenticated/service_role. `revoke_pilot_fal_account_approval` invoker/search_path vazio somente current/session_user=postgres, lock do job, contexto exato e digest canônico, replay igual converge e conflito falha. UPDATE/DELETE/TRUNCATE bloqueados; a aprovação permanece histórica, mas registro/lookup ativo rejeitam revogação. Não afeta outro titular ou estado financeiro, não revoga chave no fornecedor.

### Aposentadoria de credencial fal — proposta isolada

`pilot_fal_credential_retirements`: RLS sem policies, ACL revogada de anon/authenticated/service_role; funções invoker/search_path vazio e current/session_user=postgres. PK hash do ID, motivo fechado, digest de evidência e evento, timestamp do banco, append-only. Sem FK por job: bloqueia em ambos os papéis e em qualquer job local, não é lock de execução global. Positivo só indica ausência de aposentadoria local. Não revoga no provedor nem remove histórico.


### Retenção de captura fal — proposta isolada

`pilot_fal_capture_retention_events`: RLS sem policies, privilégios explícitos revogados de anon/authenticated/service_role, FK RESTRICT da captura, PK (read_id,revision), digests únicos, eventos append-only. Inventário e transição SECURITY INVOKER/search_path vazio, current/session_user postgres. A captura usa trigger por linha para permitir somente avanço de revisão com evento correspondente; DELETE/TRUNCATE continuam bloqueados, conteúdo nulo após purge não pode retornar. Hold inicial e política explícita, read expirado, liquidação e revisão financeira resolvida antes de purge. Não equivale a limpeza física/backup nem aprovação de retenção real.
