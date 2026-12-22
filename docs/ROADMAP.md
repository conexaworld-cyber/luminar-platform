# Roadmap de implantação

### 2026-12-21 — Estúdio: recuperação persistida via RPC (PR #23)

- Base validada `6141639f0af68879933a890f0300f7d41db68b82`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50938883981) 527 unitários + 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50938883942) 534 pgTAP + 11 Storage; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50938884206); [evidências](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7932259424).
- Proposta rollback-only `media_generation_recovery.sql`: snapshot privado por chave, leitura consistente de job/dispatch, lista de 1–100 chaves com cursor exclusivo (só pendentes ou com request ID conhecido). Jobs sem request ID ficam retidos; terminais apenas por chave conhecida para replay do recibo. Funções públicas invoker e internas definer com search_path vazio, grants explícitos apenas service_role; nenhum grant de tabela novo.
- Adaptador server-only `media-recovery-rpc.ts`: endpoints fixos, credencial server-side, validação de cursor/revisão, sem redirect/cache/retry; coordenador existente valida snapshot e confirma liquidação.
- Cobertura pgTAP e testes API reais na stack descartável: negar leitura a anon/titular/terceiro, registrar prova e descartar resposta, preservar pares concorrentes de captura/estorno, perder resposta após estorno real e confirmar terminais por replay; saldo/ledger/dispatch conferidos. Provedor e inspeção sintéticos. Gates deste incremento pendentes até conclusão no SHA e registro de evidência no PR.
- Garimpo piloto permanece congelado, sem mudança visual, preço, duração atual de 8s no repo, geração paga, worker/scheduler ativo, migração hospedada, merge ou deploy de produção. Próximo: decoder/política real, teste gratuito/sintético do motor, reconciliar duração de vídeo, modelos e custos antes de ativar.

### 2026-12-21 — Estúdio: recuperação de jobs e liquidação segura (PR #23)

- Garimpo piloto congelado no head `a71609fb0d88a99bcfbf11965f509676fd80218e`: [evidência final](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7932007039), [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50936955584) 500 unitários + 46 E2E, [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50936955718) 534 pgTAP + 11/11 Storage e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50936955746) verdes.
- Novo coordenador interno server-only `media-recovery.ts`: recebe chave de job de seleção confiável, consulta snapshot durável por porta, valida chave/estado/revisão, utiliza verificador existente e somente então grava evidência; liquidação por chave/revisão, sem valor, carteira ou preço fornecido pelo cliente. Caso gravação/settlement tenha resposta perdida, nova invocação reconsulta snapshot; pendência é retomada sem novo poll e terminal exige replay exato do recibo SQL. Timeout ou evidência inconclusiva não autoriza estorno/captura, sem despacho/reenvio. Uma tentativa por invocação, sem loop/scheduler.
- Testes de portas sintéticas incluem ordem de prova, revisão de reconciliação, falha/cancelamento definitivo, pendência, isolamento da chave, snapshots inválidos, falha de inspeção, respostas perdidas e replay. Sintaxe TS verificada localmente; Vitest e gates completos pendentes no novo SHA. Não é worker ativo, adaptador RPC, decoder, moderação ou provedor real. Próximo: proposta de leitura/listagem confiável de recuperação e adaptador RPC em stack descartável, teste integrado de perda de resposta, política/decoder e prova gratuita/sintética de motor; antes de ativar geração, reconciliar especificação de duração/modelos/custos. Sem alteração do contrato atual 8s do repo, visual, preço, dependência, flag, credencial, banco hospedado, geração paga, merge ou deploy de produção.

**Storage privado de mídia • 21/12/2026 · PR #23:** adaptador server-only `src/lib/affiliate/media-private-storage.ts` deriva caminho de contexto/manifest duráveis, reconsulta claim/job, exige bucket privado, POST sem upsert, readback autenticado com limite por stream, MIME e SHA-256 dos bytes, registra metadados somente após leitura íntegra, permite replay idêntico e não oferece URL pública, overwrite ou delete. Proposta `media_generation_storage.sql` adiciona políticas restritivas de bucket/objeto para anon/authenticated (sem impacto nos demais buckets); criação por API apenas em CI descartável. Testes de integração usam PNG sintético, API real Storage/Auth/REST, dois writes simultâneos, negação público/anon/titular/terceiro e prova do verificador antes de liquidar. Provedor/decoder/moderação continuam simulados; service_role permanece confiável e pode bypassar RLS, não autorizar uso desse adaptador por browser. Sem objeto/bucket hospedado, migração remota, geração real, URL pública, preço ou merge. Próximo: recuperação automatizada, retenção/garbage collection, decoder/política e teste de ComfyUI isolado.

**Registro privado de despacho e ativo • 21/12/2026 · PR #23:** proposta `media_generation_registry.sql` acrescenta intenção única antes de envio (true apenas na criação; replay nunca autoriza reenvio), associação imutável de provider/request após resposta ou reconciliação, contexto do verificador derivado do job e registro único de metadados do ativo com caminho derivado de workspace/titular/job/hash. RPCs trusted-only, schema privado, RLS, sem grants diretos; captura agora exige ativo registrado no mesmo job e despacho associado; ausência/cancelamento não conflita silenciosamente com ativo. Recuperação por claim consulta metadados após perda de confirmação; concorrência real de intenção/registro em CI. Somente proposta rollback em Supabase descartável; sem bucket, upload, URL pública, worker/provider real, moderação ou cobrança. Metadata não comprova bytes existentes: próxima etapa é storage privado via API com upload não-upsert, readback e decoder/política, depois reconciliação automática e biblioteca. Sem mudança visual/produção. Nenhum código externo importado.

**Verificador de resultados de mídia • 21/12/2026 · PR #23:** fronteira server-only `src/lib/affiliate/media-outcome-verifier.ts` valida contexto durável (job, fingerprint, workspace, titular, claim, provedor e request), consulta por porta confiável, exige resposta terminal inequívoca e, para sucesso, leitura privada imutável associada, hash SHA-256 dos bytes, limite provisório 10 MiB imagem / 50 MiB vídeo e inspeção por decoder/política. Vídeo MP4 8s ±0,1s, 9:16; imagens PNG/JPEG. Produz parâmetros compatíveis com RPC de proposta, digest/evento determinísticos; timeout, inconsistência ou mídia não aprovada ficam pendentes sem liquidação. Portas sintéticas nos testes; NÃO há adaptador de provedor, decoder/moderação real, storage persistente, associação de despacho persistida, rota de callback, cron, chamada RPC ou geração ativa. A próxima etapa implementará o registro privado de despacho/artefato e reconciliação; somente após validar licença/peso, custo, credenciais, segurança e direitos testar provedor. [Avaliação de motores](MEDIA_PROVIDER_EVALUATION.md) (nenhum código externo instalado/copied). Sem mudança visual/produção/migração hospedada/custo.

**Liquidação de mídia vinculada ao job • 21/12/2026 · PR #23:** proposta `media_generation_settlement.sql` registra referência privada de evidência, evento, claim, revisão e digest, impede reuso/confusão e exige saída privada referenciada para capture_pending ou evidência definitiva de ausência/cancelamento para release_pending. SQL valida vínculo e replay, não autentica callback nem comprova conteúdo externo; somente futuro verificador confiável poderá enviar provas reais. O settle trusted-only deduz ação, reserva, valor e workspace; lock do job e reserva, reutiliza o ledger e atualiza estado terminal atomicamente, replay confirma recibo. Revoga RPC de liquidação solta apenas dentro da proposta isolada. Timeout sem prova não liquida. Cancelamento antes do despacho permite release sem prova externa. 29 novas assertions pgTAP e disputa de captura/estorno em dois pares de conexões reais. Nenhum provider, arquivo real, cobrança, migração hospedada ou UI. Próximo: verificador de resultados e callbacks, recuperação de estados pendentes, storage privado e biblioteca; revisar retenção e escolher provedor/custo antes de ativar.

**Fila durável e concorrência de mídia • 21/12/2026 · PR #23:** a linha privada reserved criada junto à reserva é a fila transacional (sem gravação extra). Claim trusted-only por chave/revisão, valida sessão original/membership/entitlement/aceites/gate/preço/quota e reserva original; entrega token e lease de 5 minutos escolhida provisoriamente. Apenas um claim, sem redespacho após expiração: estado reconciliation_required mantém reserva. Se elegibilidade revogada antes do claim, vai a release_pending sem despacho/estorno automático. 15 novas assertions pgTAP e teste CI com duas conexões independentes comprovando espera simultânea em locks para duplicata, conflito de payload, disputa de saldo e claim. Propostas apenas em banco descartável; nenhum worker externo, liquidação, geração, custo ou migração hospedados. Próximo: fluxo de captura/estorno ligado ao job e comprovação de resultado, tratamento de callbacks e recuperação de pendências; depois biblioteca e provedor.

**Jobs de mídia e reserva atômica • 21/12/2026 · PR #23:** proposta SQL `supabase/proposals/media_generation_jobs.sql` + 35 assertions pgTAP em transação revertida, sem migração. Tabela privada, gate desligado, entrada trusted-only com sessão/titular/membership gravável, entitlement/aceites atuais, preço e quota ativos. Lock do entitlement serializa criação por workspace; identidade e fingerprint iguais ao contrato TypeScript. Job, reserva, ledger e quota confirmados ou revertidos juntos; replay não cobra novamente, conflito não adota reserva órfã. A proposta revoga reserva solta autenticada apenas dentro do teste. Não há UI, worker, captura/estorno vinculados ao job, armazenamento de mídia ou acesso hospedado. Próximo: testar simultaneidade real e completar outbox/claim e liquidação; revisar retenção e gerar migração via CLI fixada somente depois. Links Shopee seguem pausados.

**Validação do código `d9557eb812abcbd8c3f5ca6f2262885c87ce898f` (21/12/2026):** [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465966) aprovado (338 unitários, 33 novos, 46 E2E, lint sem erros/2 avisos, tipos e build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465807) aprovado em ambiente isolado; [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465756) aprovado em runner, não instalação local. [Preview READY](https://luminar-platform-l14rghfau-conexa-ia.vercel.app/affiliate/studio), sem mudança visual. PR #23 aberta, nenhuma migração hospedada, preços, flags, chamada externa ou merge. Próximo: persistência e reserva vinculadas atomicamente em banco local.

**Contrato de geração de mídia • 21/12/2026 · PR #23:** implementado `src/lib/affiliate/media-generation-job.ts` (preparação e máquina de estados puras), com identidade SHA-256 por workspace/titular/chave, fingerprint do pedido normalizado, catálogo de ações existente; vídeo de 8s/9:16, sem preço no cliente. Exige reserva confirmada antes do despacho, resultado privado verificado antes de captura e comprovante de liquidação antes do estado terminal. Timeout incerto exige reconciliação; não reenvia nem estorna automaticamente. Testes de contrato adicionados; sem endpoint, worker, integração, migração, persistência, cobrança ou alteração da interface. Preços e flags permanecem fechados. Próximo: persistir jobs e outbox/ledger em transação atômica local e verificar isolamento, concorrência e reconciliação antes de integrar provedores. Links reais seguem pausados. Etapa anterior no SHA `997d9bb`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506345) 305 unitários/46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506374) e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506375) aprovados.

**Estúdio de Conteúdo • 21/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23):** briefing editorial local para vídeo, imagem e legenda, com canal, benefício, estrutura sugerida, cópia e download TXT; alterações invalidam a saída anterior. Sem modelo, banco, publicação, mídia gerada ou cobrança. Preview do código `7ec0a49` verificado na Vercel. A validação de links reais permanece pausada a pedido do titular até acesso à conta proprietária da API existente; não cadastrar nova chave. Próxima etapa independente: contrato de geração de mídia e reserva idempotente, mantendo provedor, preços e flags desligados até autorização e validação. Regra: somente imagens/vídeos de afiliados Shopee podem consumir créditos.

Revisão do contrato oficial Shopee · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `5733114c40b23ad2e99be56f5011906dba883071`. Documentação autenticada consultada em 20/12/2026: [API List](https://affiliate.shopee.com.br/open_api/list), [produto](https://affiliate.shopee.com.br/open_api/list?type=product_offer), [link](https://affiliate.shopee.com.br/open_api/list?type=short_link), [autenticação](https://affiliate.shopee.com.br/open_api/document?type=authentication) e [overview](https://affiliate.shopee.com.br/open_api/document?type=overview). A busca por keyword não deve combinar listType/matchId; corrigida query e diagnóstico. IDs Int64 preservados como strings; números imprecisos rejeitados. Taxa máxima decimal convertida para pontos percentuais (0,123 = 12,3%), preço/comissão em moeda local BRL; início/fim referem-se à oferta e não à janela de vendas (segue desconhecida). Índice experimental continua fechado. Documentação confirma assinatura e generateShortLink, limite geral de 8.000 chamadas/hora, mas não lista endpoint de identidade/titularidade nem prova de escopo/vínculo do ID afiliado. O portal da conta autenticada indica que Open API ainda não foi liberada; [formulário oficial de solicitação](https://help.shopee.com.br/portal/webform/bbce78695c364ba18c9cbceb74ec9091) incluído na seção de preparação. Não foi feita solicitação, geração real de link ou alteração em produção/banco hospedado. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027634) aprovado (293 unitários e 44 E2E), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027512) aprovado. [Preview READY](https://luminar-platform-kgdjvth7w-conexa-ia.vercel.app/affiliate/shopee/garimpo). Próximo: aprovação do acesso pela Shopee, confirmar com provedor procedimento oficial de vínculo de conta/capability, revisar revogação e quota, e testar com credenciais individuais em ambiente protegido; não presumir identidade a partir de query assinada. Créditos restritos à mídia Shopee Afiliado.

Onboarding de conta Shopee Afiliado · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `e2302a0a1471b2c6910fdc8b11668de2405a10e5`. Proposta SQL fora das migrations, composta apenas em transação pgTAP revertida: RPC trusted-only revalida sessão existente, usuário confirmado, titular do workspace pessoal, membership owner, entitlement e aceites; verifica formato/validade temporal da prova fornecida pelo backend, vincula uma conta e App ID exclusivos com chaves únicas, separa namespace Seller/Afiliado e grava conexão, Vault e capability exata atomicamente. Nenhum caminho de cadastro real, credencial real, quota ativa ou consumo de créditos; rotação, revogação/transferência e retenção pendentes. Teste de quota independente com política sintética (2/minuto, não comercial). [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50691588186) aprovado (291 unitários, 44 E2E, lint/type/build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50691588107) aprovado: 16 arquivos / 409 assertions (32 novas), duas contas sintéticas, bloqueios de sessão alheia, usuário não confirmado, falta de aceite, vínculo duplicado, isolamento Vault e preservação Seller; regressão Auth/CRUD/favoritos local. Corrigidos os erros da expressão regular PostgreSQL e da primeira edição do SQL nas rodadas anteriores; SHA final verde. [Preview READY](https://luminar-platform-r5p4mi0ff-conexa-ia.vercel.app/affiliate/shopee/garimpo) inclui seção de preparação com portal oficial e aviso de bloqueio, conferida no navegador no SHA de UI anterior `f4c328d` e em E2E mobile. Não houve migração hospedada, merge ou geração de link real. Próximo: obter documentação oficial da área Abrir API do portal de afiliados, confirmar se há operação de identidade/escopo (sucesso de busca não é prova); se não houver, projetar método oficial alternativo sem assumir titularidade. Nunca solicitar App ID/secret por chat. Revisar e implementar verificador real, quota aprovada, ciclo de revogação/rotação, fluxo Auth protegido e teste com conta autorizada antes de aprovar implantação.

Links individuais Shopee · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `f649d0e992669c5eeeca7fe06dc2f7dffd5bd252`. Busca normal e interna descartam a atribuição da credencial global e expõem apenas URL canônica construída de IDs numéricos. Ação de geração exige sessão confirmada, aceite legal, plano, workspace pessoal do titular, conexão Shopee ativa e única com capability `affiliate.shopee.link.generate`, quota independente e credencial Vault vinculada ao usuário, conta externa e instante de validação; revalida autorização antes da mutação, valida domínio do resultado e não repete a mutação. Sem uso de carteira/créditos. A UI prevê gerar, abrir e copiar apenas quando gate local ativo; no hosted, exibe aviso e mantém a ação fechada. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50690022061) passou (291 unitários / 37 arquivos, 43 E2E Chromium, TypeScript, ESLint e build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50690022004) passou (pgTAP e regressão Auth/CRUD/favoritos local). [Preview READY](https://luminar-platform-63g1m26oh-conexa-ia.vercel.app/affiliate/shopee/garimpo) conferido no navegador: aviso visível, modo prévia interna, geração indisponível. Não houve geração real, mudança de schema hospedado, liberação comercial ou merge. Próximo: onboarding seguro de conta Afiliado com verificação oficial de titularidade/escopo, quota específica, testes de isolamento com duas contas e credenciais sintéticas e validação do contrato GraphQL/URL com provedor antes de qualquer abertura hospedada; retenção de favoritos continua pendente.

Favoritos autenticados do Garimpo · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `3c6f5d2d73a29dce6312da438fc7b1c586679038`. Server Actions list/set usam sessão SSR, filtro próprio por usuário/workspace, validação estrita de IDs, estado desejado idempotente e revalidação no RPC; recusam workspace que mudou. Painel lista referências por ID (sem inventar detalhes), permite remover e recarregar; ação de salvar conectada à oferta quando a busca e o modo local estiverem ativos. Gate exige GitHub Actions, flag do teste descartável, URLs loopback exatas, Auth habilitado e ausência de Vercel. Não há caminho de ativação hospedada por flag. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688910309) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688910307) aprovados: 15 arquivos pgTAP / 377 assertions, duas contas + duas sessões da mesma conta, corrida de duplicação e 23 requisições concorrentes (19 adicionais aceitas, 4 negadas após limite de 20), isolamento no mesmo workspace e entre workspaces, remoção e reuso de slot; nenhum saldo/reserva/ledger. Chromium local autenticado comprovou referência persistida após reload, remoção e reload vazio, além de cadastro, recuperação e CRUD Seller sem regressão. Busca real e botão de salvar da oferta não executados no modo local (API comercial continua bloqueada). [Preview READY](https://luminar-platform-iaec3d69t-conexa-ia.vercel.app/affiliate/shopee/garimpo) mantém seleção temporária; nenhuma alteração no banco hospedado, produção ou créditos. Próximo passo: planejar/validar geração de links com associação de credencial à conta afiliada, sem usar credencial compartilhada para atribuição; persistência real depende de revisão de retenção/termos, hidratação de ofertas e migração autorizada.

Favoritos autenticados do Garimpo · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `2bf0aa268bcafa2ebb1435c36776e15761d39cf6`. Fundação SQL em `supabase/proposals/affiliate_favorites.sql`, fora das migrations e sem integração com UI: tabela mínima de IDs Shopee por usuário/workspace (sem snapshots, links ou créditos); RLS, SELECT próprio, RPC invoker com autorização interna, limites de 20 por slots únicos, operações idempotentes e locks de conta/membership/entitlement/documentos. A CI compõe a proposta e testes numa transação pgTAP revertida: 38 novas assertions, 377 no total. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688074823) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688074840) aprovados, inclusive regressão Seller/Auth local. [Preview READY](https://luminar-platform-2mnu96p1c-conexa-ia.vercel.app/affiliate/shopee/garimpo) sem alteração funcional do frontend: favoritos seguem temporários. A concorrência é protegida por constraint e locks, mas teste com sessões simultâneas e CRUD autenticado via PostgREST ainda pendentes. Nenhum SQL foi executado no Supabase hospedado; não ativar a proposta como migração antes de revisão de retenção/termos Shopee, ciclo de remoção de membership e autorização expressa. Próxima etapa: contrato de listagem/atualização de dados reais e teste concorrente local, seguidos da integração da UI autenticada atrás dos gates.

Garimpo na [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23) · diagnóstico de um item confirmou autenticação (1 oferta em 4548 ms); a busca de 12 itens havia retornado GraphQL 10000. No preview, uma busca nova pode negociar uma única tentativa com página de 1 oferta após esse erro específico, mantendo o tamanho nas páginas subsequentes e exibindo aviso. Não repetir recusas de assinatura, permissão ou limite, nem mudar tamanho no meio da paginação. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50687292218) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50687292243) aprovados no código `eb3b86daf333dc395f9a582b93b4c99f855aaaa2`. [Preview READY](https://luminar-platform-14nm5p0kq-conexa-ia.vercel.app/affiliate/shopee/garimpo): duas páginas de 12 ofertas reais de fone Bluetooth, favorito preservado, três ofertas comparadas entre páginas, quarto botão bloqueado, tabela revisada visualmente e envio ao Estúdio com briefing organizado. Busca de regressão “fone” também retornou 12. O fallback de um item passou em testes simulados; nas consultas reais posteriores, a página normal funcionou, portanto não foi acionado. Causa raiz do 10000 ainda não confirmada. Sem alteração de banco hospedado, credenciais, flags comerciais, produção ou créditos. Favoritos continuam somente em memória. Próximo passo: revisar retenção e direitos de armazenamento da Shopee antes da persistência autenticada (ver plano do Garimpo); preparar validação de links oficiais sem atribuição indevida.

## Integração em desenvolvimento — integration/shopee-workspaces

Esta branch reúne as PRs [#20](https://github.com/conexaworld-cyber/luminar-platform/pull/20) (`759641d520cee884e53ad948dc2fc71a62fcfae9`) e [#22](https://github.com/conexaworld-cyber/luminar-platform/pull/22) (`b3c84e8314cbbd454ab0b8e6f236a76602cdfb86`). O layout dos hubs usa a disponibilidade por marketplace e perfil. Garimpo e Estúdio continuam em prévia. Nenhum acesso comercial foi liberado.

Quatro migrações receberam os identificadores já presentes no histórico hospedado, preservando os blobs SQL e a ordem. Não reaplicar as versões antigas. Validar em banco local descartável. Em outros ambientes já inicializados, comparar o histórico antes de qualquer sincronização.

Os resultados individuais abaixo pertencem às branches de origem. Para esta integração, verificar [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/quality.yml?query=branch%3Aintegration%2Fshopee-workspaces) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/database-tests.yml?query=branch%3Aintegration%2Fshopee-workspaces) no SHA da PR. Sem alteração da produção.

## Histórico da PR #22

## Fase 1 — Fundação técnica

- [x] Criar repositório independente.
- [x] Registrar visão, princípios e stack.
- [x] Estruturar Next.js, React, TypeScript, Tailwind e testes.
- [x] Validar TypeScript, ESLint, testes unitários e build no CI.

## Fase 2 — Produto e experiência

- [x] Estruturar entrada para Seller e Afiliado.
- [x] Definir jornadas de cadastro, login, recuperação, confirmação e onboarding.
- [x] Projetar e implementar prévias interativas dos fluxos.
- [x] Validar responsividade desktop/mobile com Playwright e capturas.
- [x] Definir arquitetura de informação e estados do Garimpo Shopee.
- [x] Definir direção visual própria da Luminar e implementar a primeira tela responsiva do Garimpo.
- [x] Criar navegação contextual do hub Afiliado para o Garimpo Shopee.
- [x] Criar shell compartilhado para Seller e Afiliado, com alternância de hub e navegação responsiva.
- [x] Definir estados explícitos de prévia, conexão e módulos em desenvolvimento, sem métricas fictícias.
- [x] Integrar a rota do Garimpo Shopee ao shell compartilhado do Afiliado.
- [x] Indicar a seção ativa na navegação desktop e mobile.
- [x] Criar a primeira versão do Catálogo de Produtos do Seller com busca, filtros e estados vazios.
- [x] Criar consulta server-side de detalhes do produto, escopada ao workspace selecionado e protegida pelo RLS da sessão autenticada.
- [x] Exibir dados canônicos e anúncios por marketplace na rota `/seller/products/[productId]`, incluindo estado da conexão, preço/moeda, quantidade e última sincronização quando disponíveis.
- [x] Exportar o catálogo Seller em CSV pt-BR com paginação server-side, isolamento por workspace, proteção contra fórmulas de planilha e limite explícito de volume.
- [x] Aplicar busca por nome/SKU e filtro de status diretamente na consulta server-side da exportação CSV.
- [x] Implementar importação CSV Seller com prévia, validação por linha, deduplicação de SKU e gravação atômica/idempotente em lote. Código em produção; migration aplicada; gate de liberação permanece fechado até Auth/legal.
- [x] Versionar no branch a fundação do modelo canônico, os contratos de entrada e as policies RLS do Catálogo Seller.
- [x] Implementar Server Actions e RPCs transacionais para consulta, criação e edição do Catálogo Seller, com autorização de workspace/entitlement e testes pgTAP locais.
- [ ] Validar o CRUD completo com sessão Auth real contra Supabase local via integração/E2E; cobrir arquivamento e casos negativos.
- [ ] Implementar sincronização e operações por APIs oficiais, com testes de contrato por conector.

## Fase 3 — Identidade e dados

- [x] Definir identidade única, workspaces e membership.
- [x] Desenhar ERD lógico, constraints, índices e operações transacionais.
- [x] Criar o projeto Supabase novo e independente na região sa-east-1.
- [x] Aplicar migrações para profiles, personal workspaces e memberships.
- [x] Aplicar RLS e grants mínimos para as três tabelas iniciais.
- [x] Aplicar e verificar provisionamento idempotente por auth.uid().
- [x] Testar em transação o isolamento entre dois usuários e reverter os dados de teste.
- [x] Versionar as seis migrações aplicadas e criar o teste pgTAP inicial.
- [x] Aplicar e validar no Supabase hospedado a migration atômica de importação CSV Seller, com RLS, grants mínimos e teste pgTAP.
- [x] Reconstruir a stack Supabase local a partir das migrations versionadas e executar pgTAP com sucesso na CI Database Tests #50567711174 (HEAD dc2ac07).
- [ ] Executar testes autenticados HTTP/E2E do CRUD Seller contra Supabase local com fixtures sintéticas e ambiente explicitamente isolado.
- [ ] Revisar e aprovar qualquer migration Seller para ambiente remoto de desenvolvimento em etapa separada, somente após autorização.
- [x] Automatizar pgTAP na CI com Supabase CLI 3.6.0 fixada e PostgreSQL 17; Database Tests #67–#70 concluídas com sucesso em reconstrução local completa.
- [ ] Finalizar retenção/exclusão de dados.
- [ ] Validar o ciclo de vida de credenciais no Supabase Vault escolhido na PR #15 antes do OAuth.

## Fase 4 — Backend de identidade

- [x] Fixar versões de Supabase JS/SSR, lockfile npm e Supabase CLI usado pela CI.
- [x] Implementar cliente SSR/PKCE e callback seguro no código da aplicação.
- [x] Criar templates HTML transacionais de confirmação e recuperação e intersticial anti-scanner com validação estrita do host Supabase e callback interno.
- [ ] Configurar o provedor Email, Site URL, Redirect URLs e SMTP no Supabase hospedado.
- [x] Integrar confirmação de e-mail, recuperação, sessão e logout local ao frontend atrás das flags de liberação; testes reais com caixa de e-mail permanecem pendentes.
- [x] Ligar callback de confirmação legalmente validado ao provisionamento idempotente do workspace; validar o fluxo real depois da configuração hospedada.
- [x] Criar workflow independente de migrações/pgTAP na CI com Supabase CLI 3.6.0 fixada e PostgreSQL local 17.
- [x] Confirmar execução verde da workflow local de migrations e pgTAP (Database Tests #67–#70, incluindo validação pós-merge).
- [ ] Rever default privileges para supabase_admin; até lá, usar REVOKE/GRANT explícitos em cada migração.
- [x] Implementar guard server-side dinâmico para sessão confirmada, aceite legal vigente, navegação de conta e saída local dos hubs Seller/Afiliado.
- [ ] Implementar autorização completa por hub e team membership.

## Fase 5 — Billing, conexões e Garimpo

- [ ] Definir provedor de cobrança, webhooks e idempotência.
- [ ] Implementar entitlements, carteiras e ledger com concorrência segura.
- [ ] Implementar camada de credenciais cifradas e OAuth por conector.
- [ ] Confirmar o mapeamento dos sinais do Garimpo nos campos oficialmente autorizados da Shopee.
- [ ] Aprovar janela de vendas, frescor, pesos e critérios do ranking.
- [ ] Implementar conector Shopee com testes de contrato após autorização.
- [ ] Mapear APIs oficiais, escopos e elegibilidade dos demais marketplaces.
- [ ] Implementar conectores individualmente e com testes de contrato.

## Fase 6 — Operação

- [ ] Filas, workers, retries e idempotência.
- [ ] Sentry, PostHog, Vitest e Playwright.
- [ ] Avaliar Cloudflare, n8n e Rust conforme necessidade.

## Regra de entrega

Nenhuma funcionalidade será considerada concluída sem testes e evidências. Deploy e alterações em projetos hospedados exigem autorização expressa do usuário.

## Marco de aceite legal

- [x] Duas ações separadas no cadastro: aceite dos Termos e ciência da Política.
- [x] Catálogo versionado com texto integral, hash e estado de publicação.
- [x] Histórico append-only protegido por RLS e escrita exclusivamente server-side.
- [x] Comprovante HMAC vinculado ao e-mail e às versões exatas, validado no callback PKCE.
- [x] Guard de login/onboarding para exigir versões current.
- [x] Minutas não vigentes explicitamente identificadas nas rotas legais.
- [ ] Completar e obter aprovação jurídica dos textos.
- [ ] Publicar versões finais e configurar SMTP/redirects no Supabase.
- [ ] Provisionar segredos server-only e testar signup real com mailbox.


## Estado do incremento atual — 2026-12-19

- [x] Redesenhar home pública e visões gerais Seller/Afiliado (PR #22).
- [x] Adicionar estrutura visual inicial do Estúdio de Conteúdo Afiliado sem geração real nem consumo de créditos.
- [x] Melhorar campos do formulário do Catálogo Seller e organização dos campos logísticos.
- [x] Quality #50567711210 verde no HEAD dc2ac07, incluindo Playwright E2E.
- [x] Database Tests #50567711174 verde no HEAD dc2ac07, incluindo rebuild local completo e pgTAP.
- [ ] Implementar/validar testes autenticados de ponta a ponta do CRUD Seller no Supabase local.
- [ ] Rever briefs/contratos após cada etapa e manter os estados de release verdadeiros.
- [ ] Merge e deploy somente após autorização expressa do usuário.

## Integração e publicação

- [x] Verificar as seis rotas públicas e de prévia da PR #22 e o diagnóstico simulado da PR #20 separadamente.
- [x] Conciliar os quatro identificadores de migração divergentes após comparação do SQL.
- [x] Integrar em branch de teste as mudanças compartilhadas de hubs, catálogo, testes e documentação das PRs #20 e #22.
- [ ] Reexecutar Quality e Database Tests e validar o preview combinado.
- [ ] Após autorização expressa, promover o código validado para main e conferir a publicação na Vercel. Preservar as flags de Auth e Shopee até a validação real.
