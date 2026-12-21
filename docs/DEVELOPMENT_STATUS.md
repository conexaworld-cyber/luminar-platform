# Estado do desenvolvimento

### 2026-12-21 — Evidência real e recuperação de paginação

- Head `7d1073b17bcadb961fd0c3f7ebf69fe23e2cedc8`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50833817587) aprovado; [preview READY](https://vercel.com/conexa-ia/luminar-platform-app/ERitdNp4b7x5CymgzyybiqikZQj3). Teste autenticado: 50 destaques, ventilador retornou 10 por vendas (uma oferta de cílios indevida), caixa de som retornou 47 em página de até 50 por vendas (um adaptador indevido). Página 2 de caixa de som falhou; log Vercel confirmou GraphQL código 10000, sort 2, página 2, limite 50. A API continua instável; não declarar validação integral.
- Ajuste adicional: filtro exclui extensões de cílios para a busca genérica ventilador e adaptadores/receptores/transmissores de áudio para a busca genérica caixa de som, preservando buscas explícitas de acessórios. Quando página posterior de 50 falha especificamente com 10000, interface oferece reiniciar na página 1 com 10 e a mesma ordenação; nunca muda a página silenciosamente nem ignora quotas. Validar novo CI e recuperação real no preview. Sem merge, produção ou mudança de banco.

### 2026-12-21 — Garimpo: resiliência de consulta e cache

- Validação real no preview do head `112addc55ae387ba8c51cc603701c05d7b95be79`: login confirmado, 50 destaques na página 1 e 50 na página 2, sem títulos idênticos entre as páginas; "teclado" retornou 50 ofertas. "ventilador" e "caixa de som" falharam com a mensagem específica de GraphQL 10000 mesmo após a tentativa com 10. Logs registraram stage graphql e pageSize 10; o regex de código estava incorreto.
- Nova estratégia: relevância e 50 primeiro; exclusivamente após GraphQL 10000 na primeira consulta, mesma palavra-chave com ordenação por vendas (sortType 2) e 50; se persistir o mesmo erro, 10 com a mesma ordenação. Cada tentativa respeita quota; nenhuma renegociação em páginas subsequentes, sem alterar o termo ou inserir ofertas alheias. O tamanho e a ordenação negociados seguem a paginação; UI identifica o fallback. Destaques preservam a estratégia anterior.
- Cache local por instância, usuário/workspace, gate, termo, página, tamanho e ordenação: 60 segundos, máximo 100 entradas, somente páginas normalizadas não vazias, sem atribuição compartilhada; reautorização e quota antes de qualquer leitura. Horário de origem preservado e controle de acesso/links reavaliados. Nenhum novo serviço, assinatura ou crédito. Sem alteração de banco ou produção.
- Validação necessária: CI do PR #23, deployment preview e novos testes reais de “ventilador” e “caixa de som”. Não considerar o erro externo resolvido até observar resultados pertinentes. Nenhuma mudança nos gates legais, planos, geração de links ou de mídia.

### 2026-12-21 — Garimpo: vitrine inicial e relevância da pesquisa

- Feedback real do titular: "teclado" trouxe livro, "ventilador" trouxe peça automotiva, "caixa de som" falhou e deixou a página anterior. Causa comprovada: ordenação padrão COMMISSION_DESC (5), piloto fixado em uma oferta por página. O erro externo específico ainda exige evidência de runtime.
- Contrato oficial autenticado consultado em https://affiliate.shopee.com.br/open_api/list?type=product_offer: keyword com RELEVANCE_DESC (1), destaques separados TOP_PERFORMING (listType 2), sem misturar keyword/sortType com a lista. Pedido padrão até 50 ofertas, paginação pelo pageInfo; uma negociação menor (10) exclusivamente na primeira página após erro 10000, com quota independente e aviso visível, sem alterar tamanho subsequentemente. Não gerar links atribuídos na leitura: offerLink não é solicitado; link individual continua no fluxo protegido.
- Filtro conservador por termos normalizados e contexto de título/loja afasta os exemplos de livro e peça automotiva, sem bloquear buscas explícitas por nicho. Não é classificador semântico geral; página pode ter menos resultados após descarte. Ofertas válidas de página mista são preservadas; IDs inseguros continuam descartados, página integralmente inválida continua erro. Deduplicação por loja/produto, sem completar com ofertas irrelevantes.
- Interface: busca acima das instruções de configuração, lista real de destaques ao entrar (apenas montagem cliente autenticada, sem pré-consumir quota em prefetch), ação para voltar aos destaques, filtros e seleção recolhíveis, paginação inclusive quando filtro não encontra ofertas; falha de nova busca não exibe resultados antigos. Mantidos favoritos, comparação, Estúdio, links individuais, dados de origem, lazy loading e zero créditos.
- Gate piloto/entitlements/quotas e Supabase inalterados. Branch preview PR #23; sem merge ou produção. Head anterior d7289d6e7dcb7e0d8949ee4cb75bab38757559f9: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50790483882) e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50790484069) aprovados; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50790483871) falhou. Confirmar o novo CI e o teste real no preview com sessão titular (destaques, 50 por página, teclado, ventilador, caixa de som e página seguinte). Não afirmar que a Shopee entregou 50 antes do teste.

### 2026-12-21 — Piloto gratuito do titular: Garimpo e links

- Autorização expressa recebida. Supabase compartilhado: verificado 1 entitlement ativo `pilot-shopee-owner` no workspace pessoal do titular, sem assinatura, cobrança ou créditos, válido até 28/12/2026 11:21 UTC. Políticas independentes temporárias v1: 10 buscas/60 s, 2 gerações de link/60 s, mesmo vencimento. Nenhum DDL, preço, carteira ou saldo alterado.
- Portal oficial autenticado: a conta individual tem Open API válida e App ID coincide com o ID de afiliado. Operador registrou apenas a impressão SHA-256 e o identificador do workspace em variáveis server-only sensíveis na branch preview; nenhuma credencial nova, secret copiado ou dado pessoal no Git. A correspondência efetiva com a credencial Vercel será verificada em runtime antes de gerar; resposta de mutação real ainda não observada na Luminar.
- Gate piloto específico: branch/host estável exatos, Auth ativo, e-mail convidado, workspace exato, owner pessoal, aceite atual e entitlement vigente específico. Busca real com quota e uma oferta por página (instabilidade anterior), até 50 páginas, sem link atribuído global. A antiga ação de consulta interna não autenticada é fechada quando o piloto está ativo. Link usa a API existente apenas quando o App ID corresponde à prova do portal, quota e reautorização imediatamente antes da mutação; sem fallback, retry de mutação, créditos ou assinatura. A prova manual não é verificação automatizada generalizável; a proposta de enrollment/Vault permanece local e não instalada. 
- Flags Vercel do piloto somente na branch `integration/shopee-workspaces`, PR #23; produção, release geral, planos comerciais e mídia preservados. Próximo: confirmar CI, deployment e busca + geração de link pelo titular autenticado; conferir atribuição no portal. Nenhum merge/publicação comercial. Remover flags temporárias após piloto; não estender automaticamente. A falha conhecida dos testes DB em mídia continua pendente até evidência de correção.

### 2026-12-21 — Primeiro cadastro real confirmado (piloto)

- O titular completou cadastro, confirmação de e-mail, login e onboarding Afiliado na URL estável do preview. Consulta read-only do Supabase compartilhado mostrou 2 aceites correntes válidos, 1 perfil, 1 membership ativa owner, workspace pessoal pertencente ao titular e hub inicial affiliate. Não registrar e-mail ou IDs pessoais no Git. Fluxo padrão de confirmação funcionou para este titular; nenhum teste real de recuperação de senha nesta etapa. Piloto fechado; produção e gates comerciais preservados.
- Bloqueios do Garimpo: sem entitlement no workspace, conexão Shopee inexistente, políticas de quota de search/link inexistentes e RPC de enrollment ainda não instalada. Catálogo de planos permanece draft; não ativar assinatura/carteira/crédito. A credencial Shopee já está configurada na Vercel; não criar outra nem usar como fallback de comissões para terceiros. Propor autorização de entitlement temporário de teste, limites conservadores sem créditos e implantação revisada do onboarding individual. Verificar fingerprint do App ID via portal/servidor e provar chamada real antes de vincular; sem expor credenciais e sem transação de vínculo sem prova. Nenhuma mudança hospedada neste checkpoint.
- Head anterior `cb53c2f8c545821d1e539be7a0d1a1cc23fe4399`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50785583340) e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50785583345) aprovados; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50785583318) falhou, não declarar suite verde.

### 2026-12-21 — Piloto fechado autorizado: versões legais e Auth

- Responsável autorizou a ativação restrita; a versão privada v6 serviu de base para textos limitados ao piloto gratuito, individual, adulto, sem contratação ou geração comercial. Foram registradas duas novas versões `2026.12-pilot.1` no Supabase compartilhado conexa.IA (sem sobrescrever drafts ou aceitar em nome de usuário): Terms SHA-256 `c09c6c1df4cea1dd4307b19018cadf30f0d19fdf3b36fc899e2d434b0dc77d5f`; Privacy SHA-256 `a330f64f8e89f45b99d78edd6ffe9f0bfd2aca7e73da9edc55f4ca08d0ca94e3`. Verificação SQL: quatro hashes válidos, apenas duas versões correntes visíveis a anon. A aprovação do responsável vale apenas para piloto; não houve parecer jurídico, conferência documental externa ou aprovação comercial. A revisão de retenção, transferências/fornecedores e lançamento público permanece pendente. Não duplicar dados pessoais do controlador ou convite no Git.
- Configuração confirmada: Supabase Auth Email e Confirm email ligados, redirect do preview permitido, Site URL compartilhado preservado. Tentativas de salvar template condicional de confirmação não persistiram; modelo original mantido, sem alteração de SMTP, recuperação ou conta antiga. O callback PKCE com prova legal assinada continua obrigatório; fallback direto não oferece intersticial scanner-safe e precisa de teste humano.
- Vercel: URL/ chave publicável do Supabase compartilhado e Site URL estável confirmados/regravados exclusivamente na branch. `LUMINAR_AUTH_ENABLED=true` e `LUMINAR_LEGAL_CONSENT_READY=true` configuradas **somente na branch** integration/shopee-workspaces, com e-mail convidado server-only. Flags genéricas e de produção/desenvolvimento continuam false. Novo deploy necessário para incorporar env; confirmar READY, página legal e formulário real antes de convidar o usuário a cadastrar-se; não criar conta ou gravar aceite sem ação do titular.
- Código de restrição `b8c8cabb2815fcdafc0d395f255c8e89ed346b46`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50783804560) e [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50783804479) aprovados; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50783804509) falhou na etapa de mídia/concurrency/queue; não declarar suite verde. Sem merge, migração de schema, nova credencial Shopee, ativação comercial ou cobrança.

### 2026-12-21 — Preparação do piloto de cadastro restrito

- Autorizado pelo responsável um piloto para um único e-mail. Configuração exclusivamente server-side, sem endereço pessoal no repositório. Preview exige branch de integração, URL estável exata, e-mail individual válido e todos os gates Auth/legal originais. Cadastro, login, recuperação, callback e cliente SSR recusam conta fora da lista; recuperação não revela existência. A origem estável preserva cookie PKCE. Produção e CI local não alterados.
- As flags Auth/legal continuam desligadas: os dois projetos hospedados ainda têm apenas versões legais `draft`, não vigentes. Não publicar minutas como se aprovadas, nem alterar configuração global do Supabase compartilhado. O piloto requer aprovação do texto limitado de teste, validação de versões/hash/registro, confirmação do redirect exato e templates compatíveis, seguida de ativação limitada à branch e teste pelo titular. Nenhuma conta ou e-mail criado nesta etapa. Nenhuma migração, cobrança, geração de link, merge ou liberação pública.

### 2026-12-21 — Shopee: validação do titular e links individuais

- Portal oficial: acesso à Open API confirmado na conta titular e geração manual de um short link real concluída.
- Diagnóstico temporário no preview (`ac9eb1266341e9c57018f0256f8ae138df784b35`): POST retornou `forbidden` antes da confirmação de correspondência do App ID e da chamada à Shopee. Não houve comprovação de sucesso via API Vercel; sem novas tentativas automáticas. Rota removida neste checkpoint; o preview imutável anterior tinha expiração curta e acesso restrito.
- `generateShortLink` aceita URL e `subIds` para rastreamento, não troca o beneficiário de comissões. Próximo passo: validação segura da credencial existente e vínculo verificado ao workspace pessoal do titular; outros afiliados devem usar conexão própria autorizada. Sem fallback global, cobrança de créditos, alteração de segredos, aplicação de migração hospedada ou merge de produção.
- Checkpoint anterior de armazenamento: Quality e OpenDesign passaram; suíte SQL 520/520 passou, mas o teste integrado de isolamento falhou na atualização administrativa de usuário Auth de teste (run 50729172606), ainda pendente de correção/validação.

**Storage privado de mídia • 21/12/2026 · PR #23:** adaptador server-only `src/lib/affiliate/media-private-storage.ts` deriva caminho de contexto/manifest duráveis, reconsulta claim/job, exige bucket privado, POST sem upsert, readback autenticado com limite por stream, MIME e SHA-256 dos bytes, registra metadados somente após leitura íntegra, permite replay idêntico e não oferece URL pública, overwrite ou delete. Proposta `media_generation_storage.sql` adiciona políticas restritivas de bucket/objeto para anon/authenticated (sem impacto nos demais buckets); criação por API apenas em CI descartável. Testes de integração usam PNG sintético, API real Storage/Auth/REST, dois writes simultâneos, negação público/anon/titular/terceiro e prova do verificador antes de liquidar. Provedor/decoder/moderação continuam simulados; service_role permanece confiável e pode bypassar RLS, não autorizar uso desse adaptador por browser. Sem objeto/bucket hospedado, migração remota, geração real, URL pública, preço ou merge. Próximo: recuperação automatizada, retenção/garbage collection, decoder/política e teste de ComfyUI isolado.

**Validação do código `43f3bd6772fd669c4c377e235ff2767cf77c1a87` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50727601980) aprovado (518 pgTAP, 30 novos; Auth/REST/Chromium e contenção real de dois novos pares, exatamente uma intenção autorizada e um ativo registrado; captura/estorno preservados); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50727602068) aprovado (374 unitários, 46 E2E, tipos/build, lint 0 erros/2 avisos); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50727602051) aprovado em runner temporário; [preview READY](https://luminar-platform-50he3vmqg-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. ECC via CI; revisão de escopo sem credenciais ou dependências novas, sem scanner dedicado/advisors local/medição de cobertura nesta etapa. PR #23 aberta. Nenhum bucket, objeto real, provedor, migração hospedada, cobrança ou merge. Próximo: armazenamento privado via API Storage em CI isolado, upload sem upsert + readback e vínculo de evidência, testes de acesso cruzado; depois reconciliação e ComfyUI.

**Registro privado de despacho e ativo • 21/12/2026 · PR #23:** proposta `media_generation_registry.sql` acrescenta intenção única antes de envio (true apenas na criação; replay nunca autoriza reenvio), associação imutável de provider/request após resposta ou reconciliação, contexto do verificador derivado do job e registro único de metadados do ativo com caminho derivado de workspace/titular/job/hash. RPCs trusted-only, schema privado, RLS, sem grants diretos; captura agora exige ativo registrado no mesmo job e despacho associado; ausência/cancelamento não conflita silenciosamente com ativo. Recuperação por claim consulta metadados após perda de confirmação; concorrência real de intenção/registro em CI. Somente proposta rollback em Supabase descartável; sem bucket, upload, URL pública, worker/provider real, moderação ou cobrança. Metadata não comprova bytes existentes: próxima etapa é storage privado via API com upload não-upsert, readback e decoder/política, depois reconciliação automática e biblioteca. Sem mudança visual/produção. Nenhum código externo importado.

**Validação do código `220b368d5d448b79676de8291fcad07902181954` (21/12/2026):** [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50725557191) aprovado (374 unitários, 36 novos do verificador, 46 E2E, tipos/build, lint 0 erros/2 avisos preexistentes); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50725557205) aprovado (488 pgTAP, Auth/REST/Chromium, disputa de locks e captura/estorno); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50725557829) aprovado no runner temporário; [preview READY](https://luminar-platform-g7w37e17c-conexa-ia.vercel.app/affiliate/studio), visual inalterado. PR #23 aberta. ECC usada via verificação CI; sem scanner de segredos dedicado local nem cobertura medida; revisão de escopo sem credenciais/novas dependências. Portas sintéticas não comprovam recibos/mídias reais. Próximo: persistir associação de despacho e artefato privado, reconciliar pendências e preparar teste real de motor open source isolado sem novos custos fixos. Nenhuma migração hospedada, geração, preço, gate, chamada paga ou merge.

**Verificador de resultados de mídia • 21/12/2026 · PR #23:** fronteira server-only `src/lib/affiliate/media-outcome-verifier.ts` valida contexto durável (job, fingerprint, workspace, titular, claim, provedor e request), consulta por porta confiável, exige resposta terminal inequívoca e, para sucesso, leitura privada imutável associada, hash SHA-256 dos bytes, limite provisório 10 MiB imagem / 50 MiB vídeo e inspeção por decoder/política. Vídeo MP4 8s ±0,1s, 9:16; imagens PNG/JPEG. Produz parâmetros compatíveis com RPC de proposta, digest/evento determinísticos; timeout, inconsistência ou mídia não aprovada ficam pendentes sem liquidação. Portas sintéticas nos testes; NÃO há adaptador de provedor, decoder/moderação real, storage persistente, associação de despacho persistida, rota de callback, cron, chamada RPC ou geração ativa. A próxima etapa implementará o registro privado de despacho/artefato e reconciliação; somente após validar licença/peso, custo, credenciais, segurança e direitos testar provedor. [Avaliação de motores](MEDIA_PROVIDER_EVALUATION.md) (nenhum código externo instalado/copied). Sem mudança visual/produção/migração hospedada/custo.

**Validação do código `177272d9cbee44a8d06a581d58d58bdff914ce73` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50724164106) aprovado (488 pgTAP, 29 novos; regressão Auth/CRUD/favoritos aprovada; dois novos pares de transações simultâneas de captura e release, uma movimentação de cada tipo, saldo/ledger consistentes); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50724164130) aprovado (338 unitários, 46 E2E, lint 0 erros/2 avisos, tipos/build); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50724164139) aprovado no runner. [Preview READY](https://luminar-platform-pktekyw8d-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. PR #23 aberta; provas sintéticas, não houve chamadas externas, migração hospedada, valor real ou merge. Próximo: verificação real de recibos e arquivos privados, integração de eventos/reconciliação, biblioteca; gate e provedor desativados até autorização. A liquidação SQL não atesta existência de ativo nem autentica callback; não expor entrada confiável diretamente.

**Liquidação de mídia vinculada ao job • 21/12/2026 · PR #23:** proposta `media_generation_settlement.sql` registra referência privada de evidência, evento, claim, revisão e digest, impede reuso/confusão e exige saída privada referenciada para capture_pending ou evidência definitiva de ausência/cancelamento para release_pending. SQL valida vínculo e replay, não autentica callback nem comprova conteúdo externo; somente futuro verificador confiável poderá enviar provas reais. O settle trusted-only deduz ação, reserva, valor e workspace; lock do job e reserva, reutiliza o ledger e atualiza estado terminal atomicamente, replay confirma recibo. Revoga RPC de liquidação solta apenas dentro da proposta isolada. Timeout sem prova não liquida. Cancelamento antes do despacho permite release sem prova externa. 29 novas assertions pgTAP e disputa de captura/estorno em dois pares de conexões reais. Nenhum provider, arquivo real, cobrança, migração hospedada ou UI. Próximo: verificador de resultados e callbacks, recuperação de estados pendentes, storage privado e biblioteca; revisar retenção e escolher provedor/custo antes de ativar.

**Validação do código `69ff847c84ba1381ddb18382cd8b75b582bd762d` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50723330517) aprovado (459 pgTAP, 15 novos; regressão Auth/CRUD/favoritos aprovada; 3 pares de solicitações com contenção real de locks e 1 par de claims simultâneos, apenas 1 aquisição, quota/saldo/ledger invariantes, expiração sem redespacho e gate fechado bloqueia despacho); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50723331607) aprovado (338 unitários, 46 E2E, lint 0 erros/2 avisos, tipos/build); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50723330445) aprovado no runner. [Preview READY](https://luminar-platform-mrrnl2wy2-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. PR #23 aberta; nenhum worker externo, migração hospedada, preço ativo hospedado, provider, liquidação ou merge. Próximo: captura/estorno vinculados à reserva/job e provas verificáveis do resultado, integração de estado e reconciliação; revisar retenção e gerar migração local somente posteriormente.

**Fila durável e concorrência de mídia • 21/12/2026 · PR #23:** a linha privada reserved criada junto à reserva é a fila transacional (sem gravação extra). Claim trusted-only por chave/revisão, valida sessão original/membership/entitlement/aceites/gate/preço/quota e reserva original; entrega token e lease de 5 minutos escolhida provisoriamente. Apenas um claim, sem redespacho após expiração: estado reconciliation_required mantém reserva. Se elegibilidade revogada antes do claim, vai a release_pending sem despacho/estorno automático. 15 novas assertions pgTAP e teste CI com duas conexões independentes comprovando espera simultânea em locks para duplicata, conflito de payload, disputa de saldo e claim. Propostas apenas em banco descartável; nenhum worker externo, liquidação, geração, custo ou migração hospedados. Próximo: fluxo de captura/estorno ligado ao job e comprovação de resultado, tratamento de callbacks e recuperação de pendências; depois biblioteca e provedor.

**Validação do código `b218024a201ada727cb33b19c19c371d4fe21f31` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50722311261) aprovado (444 pgTAP, 35 novos; regressão Auth/CRUD/favoritos aprovada); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50722311214) aprovado (338 unitários, 46 E2E, lint sem erros/2 avisos, tipos/build); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50722311191) aprovado no runner. [Preview READY](https://luminar-platform-4h1c2z47u-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. PR #23 aberta; SQL proposta revertida, nenhuma migração hospedada, preço, gate, worker, aquisição ou merge. Próximo: teste simultâneo real, fila durável/claim, liquidação vinculada e revisão de retenção antes de gerar migração via CLI; não usar serviço pago nem alterar banco hospedado.

**Jobs de mídia e reserva atômica • 21/12/2026 · PR #23:** proposta SQL `supabase/proposals/media_generation_jobs.sql` + 35 assertions pgTAP em transação revertida, sem migração. Tabela privada, gate desligado, entrada trusted-only com sessão/titular/membership gravável, entitlement/aceites atuais, preço e quota ativos. Lock do entitlement serializa criação por workspace; identidade e fingerprint iguais ao contrato TypeScript. Job, reserva, ledger e quota confirmados ou revertidos juntos; replay não cobra novamente, conflito não adota reserva órfã. A proposta revoga reserva solta autenticada apenas dentro do teste. Não há UI, worker, captura/estorno vinculados ao job, armazenamento de mídia ou acesso hospedado. Próximo: testar simultaneidade real e completar outbox/claim e liquidação; revisar retenção e gerar migração via CLI fixada somente depois. Links Shopee seguem pausados.

**Validação do código `d9557eb812abcbd8c3f5ca6f2262885c87ce898f` (21/12/2026):** [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465966) aprovado (338 unitários, 33 novos, 46 E2E, lint sem erros/2 avisos, tipos e build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465807) aprovado em ambiente isolado; [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465756) aprovado em runner, não instalação local. [Preview READY](https://luminar-platform-l14rghfau-conexa-ia.vercel.app/affiliate/studio), sem mudança visual. PR #23 aberta, nenhuma migração hospedada, preços, flags, chamada externa ou merge. Próximo: persistência e reserva vinculadas atomicamente em banco local.

**Contrato de geração de mídia • 21/12/2026 · PR #23:** implementado `src/lib/affiliate/media-generation-job.ts` (preparação e máquina de estados puras), com identidade SHA-256 por workspace/titular/chave, fingerprint do pedido normalizado, catálogo de ações existente; vídeo de 8s/9:16, sem preço no cliente. Exige reserva confirmada antes do despacho, resultado privado verificado antes de captura e comprovante de liquidação antes do estado terminal. Timeout incerto exige reconciliação; não reenvia nem estorna automaticamente. Testes de contrato adicionados; sem endpoint, worker, integração, migração, persistência, cobrança ou alteração da interface. Preços e flags permanecem fechados. Próximo: persistir jobs e outbox/ledger em transação atômica local e verificar isolamento, concorrência e reconciliação antes de integrar provedores. Links reais seguem pausados. Etapa anterior no SHA `997d9bb`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506345) 305 unitários/46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506374) e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506375) aprovados.

**Estúdio de Conteúdo • 21/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23):** briefing editorial local para vídeo, imagem e legenda, com canal, benefício, estrutura sugerida, cópia e download TXT; alterações invalidam a saída anterior. Sem modelo, banco, publicação, mídia gerada ou cobrança. Preview do código `7ec0a49` verificado na Vercel. A validação de links reais permanece pausada a pedido do titular até acesso à conta proprietária da API existente; não cadastrar nova chave. Próxima etapa independente: contrato de geração de mídia e reserva idempotente, mantendo provedor, preços e flags desligados até autorização e validação. Regra: somente imagens/vídeos de afiliados Shopee podem consumir créditos.

Links individuais e OpenDesign • 20/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `36d1aef0039ab62963f8842036815df6f0b18a54`. Releitura do Vault após a reautorização bloqueia credencial alterada/removida (inclusive App ID ou segredo alterados com mesmo timestamp), sem repetir mutação. Testes sintéticos de dois titulares verificam assinaturas independentes do mesmo produto, links distintos, bloqueio cruzado de workspace, ausência de fallback para API de descoberta e quatro casos de rotação/revogação. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50718162897) aprovado (301 unitários, 44 E2E, lint/types/build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50718162922) aprovado. [OpenDesign CLI smoke](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50718162916) aprovado: fonte oficial fixada em ed27ee546ea8a3a99e8842dbf118c4ecce8073e1, Node 24/pnpm 10.33.2, install/build, CLI --help e mcp install codex --print; isso comprova a CLI no runner, não instalação local ou servidor MCP ativo. Download TLS falhou no executor; nenhuma desativação de TLS. ECC verification-loop aplicado via CI e revisão focada; nenhuma mudança de UI. [Preview READY](https://luminar-platform-hy218x4bo-conexa-ia.vercel.app/affiliate/shopee/garimpo), sem alteração de busca já validada. Usuário confirmou acesso à conta titular mas só poderá entrar no portal no trabalho amanhã; não solicitar nova API, senha ou segredo no chat. Próximo: confirmar conta proprietária e evidência oficial de vínculo/atribuição, testar geração real exclusivamente no escopo autorizado, manter gate hospedado fechado até comprovação. Sem chamada real de geração, mudanças no banco hospedado ou merge. Créditos apenas para geração de imagens/vídeos Shopee Afiliado.

Garimpo — filtros, paginação, BRL e isolamento • 20/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `fe00a99fe3bbf701d6c94af43f46018984636564`. Formatação monetária em 2 casas nas ofertas, comparação e projeção, preservando precisão original para filtro/ordenação/simulação; testes de atribuição adicionais bloqueiam troca de usuário e revogação de capability antes da chamada. [Preview READY](https://luminar-platform-ajnlbgrju-conexa-ia.vercel.app/affiliate/shopee/garimpo): busca oficial fone bluetooth com API existente (12 ofertas na página 1 e 12 distintas na página 2; retorno à página 1 restaurou a mesma sequência), preço máximo R$ 100 (6/12), ordenação crescente por preço e decrescente por comissão, filtro combinado 50 vendas/R$ 10/avaliação ≥ 4 (3/12 ordenadas por vendas), comparação de 2 ofertas e centavos conferidos (14,5167 → R$ 14,52). [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50716945706) aprovado: 296 unitários, 44 E2E, lint, types, build; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50716945722) aprovado. ECC verification-loop e Open Design web-design-guidelines disponíveis e seguidos no escopo (sem CLI Open Design; revisão do diff e UI focada, não auditoria visual completa). Sem nova API, alteração de segredo, consumo de créditos para busca, migração hospedada ou merge. Próximo: comprovação segura da atribuição individual pelo provedor e teste real de geração somente para conta titular validada; credencial compartilhada serve à descoberta, não atribuição a terceiros. A liberação pública continua fechada.

Validação real do Garimpo • 20/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `5733114c40b23ad2e99be56f5011906dba883071`. A conta consultada anteriormente no portal não é a associada à API existente na Vercel. Reutilizar as credenciais já configuradas, sem criar outra API. [Preview](https://luminar-platform-kgdjvth7w-conexa-ia.vercel.app/affiliate/shopee/garimpo): busca real `fone bluetooth` retornou 12/12 ofertas da API brasileira, com preços BRL, estimativas de comissão, vendas, avaliações, links canônicos sem atribuição e próxima página disponível. Nenhuma geração de link, alteração de segredo ou banco hospedado, merge ou promoção a produção. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027634) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027512) já aprovados para esse código. Busca permanece sem créditos; apenas mídia Shopee Afiliado pode consumi-los. Próximo: validar paginação/filtros, arredondamento visual de valores monetários e fluxo de atribuição individual; sucesso da consulta não comprova titularidade ou autorização de gerar links para terceiros. Não há pendência de solicitar nova API para descoberta.

Revisão do contrato oficial Shopee · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `5733114c40b23ad2e99be56f5011906dba883071`. Documentação autenticada consultada em 20/12/2026: [API List](https://affiliate.shopee.com.br/open_api/list), [produto](https://affiliate.shopee.com.br/open_api/list?type=product_offer), [link](https://affiliate.shopee.com.br/open_api/list?type=short_link), [autenticação](https://affiliate.shopee.com.br/open_api/document?type=authentication) e [overview](https://affiliate.shopee.com.br/open_api/document?type=overview). A busca por keyword não deve combinar listType/matchId; corrigida query e diagnóstico. IDs Int64 preservados como strings; números imprecisos rejeitados. Taxa máxima decimal convertida para pontos percentuais (0,123 = 12,3%), preço/comissão em moeda local BRL; início/fim referem-se à oferta e não à janela de vendas (segue desconhecida). Índice experimental continua fechado. Documentação confirma assinatura e generateShortLink, limite geral de 8.000 chamadas/hora, mas não lista endpoint de identidade/titularidade nem prova de escopo/vínculo do ID afiliado. O portal da conta autenticada indica que Open API ainda não foi liberada; [formulário oficial de solicitação](https://help.shopee.com.br/portal/webform/bbce78695c364ba18c9cbceb74ec9091) incluído na seção de preparação. Não foi feita solicitação, geração real de link ou alteração em produção/banco hospedado. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027634) aprovado (293 unitários e 44 E2E), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027512) aprovado. [Preview READY](https://luminar-platform-kgdjvth7w-conexa-ia.vercel.app/affiliate/shopee/garimpo). Próximo: aprovação do acesso pela Shopee, confirmar com provedor procedimento oficial de vínculo de conta/capability, revisar revogação e quota, e testar com credenciais individuais em ambiente protegido; não presumir identidade a partir de query assinada. Créditos restritos à mídia Shopee Afiliado.

Onboarding de conta Shopee Afiliado · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `e2302a0a1471b2c6910fdc8b11668de2405a10e5`. Proposta SQL fora das migrations, composta apenas em transação pgTAP revertida: RPC trusted-only revalida sessão existente, usuário confirmado, titular do workspace pessoal, membership owner, entitlement e aceites; verifica formato/validade temporal da prova fornecida pelo backend, vincula uma conta e App ID exclusivos com chaves únicas, separa namespace Seller/Afiliado e grava conexão, Vault e capability exata atomicamente. Nenhum caminho de cadastro real, credencial real, quota ativa ou consumo de créditos; rotação, revogação/transferência e retenção pendentes. Teste de quota independente com política sintética (2/minuto, não comercial). [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50691588186) aprovado (291 unitários, 44 E2E, lint/type/build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50691588107) aprovado: 16 arquivos / 409 assertions (32 novas), duas contas sintéticas, bloqueios de sessão alheia, usuário não confirmado, falta de aceite, vínculo duplicado, isolamento Vault e preservação Seller; regressão Auth/CRUD/favoritos local. Corrigidos os erros da expressão regular PostgreSQL e da primeira edição do SQL nas rodadas anteriores; SHA final verde. [Preview READY](https://luminar-platform-r5p4mi0ff-conexa-ia.vercel.app/affiliate/shopee/garimpo) inclui seção de preparação com portal oficial e aviso de bloqueio, conferida no navegador no SHA de UI anterior `f4c328d` e em E2E mobile. Não houve migração hospedada, merge ou geração de link real. Próximo: obter documentação oficial da área Abrir API do portal de afiliados, confirmar se há operação de identidade/escopo (sucesso de busca não é prova); se não houver, projetar método oficial alternativo sem assumir titularidade. Nunca solicitar App ID/secret por chat. Revisar e implementar verificador real, quota aprovada, ciclo de revogação/rotação, fluxo Auth protegido e teste com conta autorizada antes de aprovar implantação.

Links individuais Shopee · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `f649d0e992669c5eeeca7fe06dc2f7dffd5bd252`. Busca normal e interna descartam a atribuição da credencial global e expõem apenas URL canônica construída de IDs numéricos. Ação de geração exige sessão confirmada, aceite legal, plano, workspace pessoal do titular, conexão Shopee ativa e única com capability `affiliate.shopee.link.generate`, quota independente e credencial Vault vinculada ao usuário, conta externa e instante de validação; revalida autorização antes da mutação, valida domínio do resultado e não repete a mutação. Sem uso de carteira/créditos. A UI prevê gerar, abrir e copiar apenas quando gate local ativo; no hosted, exibe aviso e mantém a ação fechada. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50690022061) passou (291 unitários / 37 arquivos, 43 E2E Chromium, TypeScript, ESLint e build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50690022004) passou (pgTAP e regressão Auth/CRUD/favoritos local). [Preview READY](https://luminar-platform-63g1m26oh-conexa-ia.vercel.app/affiliate/shopee/garimpo) conferido no navegador: aviso visível, modo prévia interna, geração indisponível. Não houve geração real, mudança de schema hospedado, liberação comercial ou merge. Próximo: onboarding seguro de conta Afiliado com verificação oficial de titularidade/escopo, quota específica, testes de isolamento com duas contas e credenciais sintéticas e validação do contrato GraphQL/URL com provedor antes de qualquer abertura hospedada; retenção de favoritos continua pendente.

Favoritos autenticados do Garimpo · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `3c6f5d2d73a29dce6312da438fc7b1c586679038`. Server Actions list/set usam sessão SSR, filtro próprio por usuário/workspace, validação estrita de IDs, estado desejado idempotente e revalidação no RPC; recusam workspace que mudou. Painel lista referências por ID (sem inventar detalhes), permite remover e recarregar; ação de salvar conectada à oferta quando a busca e o modo local estiverem ativos. Gate exige GitHub Actions, flag do teste descartável, URLs loopback exatas, Auth habilitado e ausência de Vercel. Não há caminho de ativação hospedada por flag. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688910309) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688910307) aprovados: 15 arquivos pgTAP / 377 assertions, duas contas + duas sessões da mesma conta, corrida de duplicação e 23 requisições concorrentes (19 adicionais aceitas, 4 negadas após limite de 20), isolamento no mesmo workspace e entre workspaces, remoção e reuso de slot; nenhum saldo/reserva/ledger. Chromium local autenticado comprovou referência persistida após reload, remoção e reload vazio, além de cadastro, recuperação e CRUD Seller sem regressão. Busca real e botão de salvar da oferta não executados no modo local (API comercial continua bloqueada). [Preview READY](https://luminar-platform-iaec3d69t-conexa-ia.vercel.app/affiliate/shopee/garimpo) mantém seleção temporária; nenhuma alteração no banco hospedado, produção ou créditos. Próximo passo: planejar/validar geração de links com associação de credencial à conta afiliada, sem usar credencial compartilhada para atribuição; persistência real depende de revisão de retenção/termos, hidratação de ofertas e migração autorizada.

Favoritos autenticados do Garimpo · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `2bf0aa268bcafa2ebb1435c36776e15761d39cf6`. Fundação SQL em `supabase/proposals/affiliate_favorites.sql`, fora das migrations e sem integração com UI: tabela mínima de IDs Shopee por usuário/workspace (sem snapshots, links ou créditos); RLS, SELECT próprio, RPC invoker com autorização interna, limites de 20 por slots únicos, operações idempotentes e locks de conta/membership/entitlement/documentos. A CI compõe a proposta e testes numa transação pgTAP revertida: 38 novas assertions, 377 no total. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688074823) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688074840) aprovados, inclusive regressão Seller/Auth local. [Preview READY](https://luminar-platform-2mnu96p1c-conexa-ia.vercel.app/affiliate/shopee/garimpo) sem alteração funcional do frontend: favoritos seguem temporários. A concorrência é protegida por constraint e locks, mas teste com sessões simultâneas e CRUD autenticado via PostgREST ainda pendentes. Nenhum SQL foi executado no Supabase hospedado; não ativar a proposta como migração antes de revisão de retenção/termos Shopee, ciclo de remoção de membership e autorização expressa. Próxima etapa: contrato de listagem/atualização de dados reais e teste concorrente local, seguidos da integração da UI autenticada atrás dos gates.

Garimpo na [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23) · diagnóstico de um item confirmou autenticação (1 oferta em 4548 ms); a busca de 12 itens havia retornado GraphQL 10000. No preview, uma busca nova pode negociar uma única tentativa com página de 1 oferta após esse erro específico, mantendo o tamanho nas páginas subsequentes e exibindo aviso. Não repetir recusas de assinatura, permissão ou limite, nem mudar tamanho no meio da paginação. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50687292218) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50687292243) aprovados no código `eb3b86daf333dc395f9a582b93b4c99f855aaaa2`. [Preview READY](https://luminar-platform-14nm5p0kq-conexa-ia.vercel.app/affiliate/shopee/garimpo): duas páginas de 12 ofertas reais de fone Bluetooth, favorito preservado, três ofertas comparadas entre páginas, quarto botão bloqueado, tabela revisada visualmente e envio ao Estúdio com briefing organizado. Busca de regressão “fone” também retornou 12. O fallback de um item passou em testes simulados; nas consultas reais posteriores, a página normal funcionou, portanto não foi acionado. Causa raiz do 10000 ainda não confirmada. Sem alteração de banco hospedado, credenciais, flags comerciais, produção ou créditos. Favoritos continuam somente em memória. Próximo passo: revisar retenção e direitos de armazenamento da Shopee antes da persistência autenticada (ver plano do Garimpo); preparar validação de links oficiais sem atribuição indevida.

Garimpo na [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23) · filtros de preço inicial, vendas, comissão por venda e avaliação na página atual. A simulação compara cada oferta com o custo total, as vendas previstas pelo usuário e a meta de lucro. O cálculo ocorre no navegador, sem créditos. Código `0f2660dc7177fbe6c27e796cc7ccab007f3ea0df` aprovado em [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50684716185) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50684716180). No preview, 12 ofertas de fones, 4 após filtros e 3 dentro da meta no cenário testado. O custo deve usar a moeda da comissão. Não inferir conversões, concorrência ou pontuação a partir de vendas da loja.

Somente a geração de imagens e vídeos do Afiliado Shopee usa créditos. Seller, demais marketplaces e todas as outras operações, inclusive Garimpo e paginação, independem de saldo. A migração `20261220214054_scope_credits_to_shopee_affiliate_media.sql` foi aplicada e verificada somente no projeto compartilhado de preview. Substitui o nome provisório 20261220165000 com o mesmo SQL. A base compartilhada usa uma migração consolidada própria. Não repetir a aplicação. Os três preços de geração seguem inativos. Nenhuma reserva ou movimentação foi criada. O preview reutiliza até cinco páginas por 60 segundos. Somente erros HTTP 502, 503 e 504 rápidos e sem Retry-After permitem uma repetição da consulta.

## Garimpo Shopee · 20/12/2026

A [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23) está aberta. O [Garimpo Shopee](https://luminar-platform-app-git-integration-shopee-wo-bca88a-conexa-ia.vercel.app/affiliate/shopee/garimpo) oferece consulta interna somente na branch de integração em domínio de preview protegido pelo SSO da Vercel. Preservar a proteção do projeto. Para desligar, remover `LUMINAR_GARIMPO_INTERNAL_PREVIEW` da branch e reimplantar o preview. Não há alteração em produção.

- Consulta técnica por palavra-chave à API oficial, até 12 ofertas por página e 50 páginas. Sem gravação em workspace, link com atribuição ou débito de créditos. A proteção contra repetição por instância não substitui o limite de uso comercial.
- Validação manual na Vercel com fones Bluetooth e cadeiras de escritório. Conferidos imagens, links de produto, ordenação por preço, comissão e vendas, filtro de avaliação e manutenção do termo pesquisado na paginação. Uma recusa GraphQL foi seguida de sucesso ao repetir. Os resultados anteriores ficam visíveis e identificados se a consulta falhar.
- A ordenação e o filtro se aplicam à página atual. Preservar a distinção entre zero e ausência de dados. Não inferir moeda, janela de vendas ou concorrência com base nos campos atuais.
- Antes da liberação comercial, validar autorização, plano e limite de consultas sem carteira com uma sessão aprovada. Manter pontuação experimental desligada até confirmar a semântica dos campos.

Código `9a2ef3319033fef7edcdf8a447bdaf51053ea735` aprovado em [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50647550503) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50647550555).

## Integração em desenvolvimento — integration/shopee-workspaces

Esta branch reúne as PRs [#20](https://github.com/conexaworld-cyber/luminar-platform/pull/20) (`759641d520cee884e53ad948dc2fc71a62fcfae9`) e [#22](https://github.com/conexaworld-cyber/luminar-platform/pull/22) (`b3c84e8314cbbd454ab0b8e6f236a76602cdfb86`). O layout dos hubs usa a disponibilidade por marketplace e perfil. Garimpo e Estúdio continuam em prévia. Nenhum acesso comercial foi liberado.

Quatro migrações receberam os identificadores já presentes no histórico hospedado, preservando os blobs SQL e a ordem. Não reaplicar as versões antigas. Validar em banco local descartável. Em outros ambientes já inicializados, comparar o histórico antes de qualquer sincronização.

Os resultados individuais abaixo pertencem às branches de origem. Para esta integração, verificar [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/quality.yml?query=branch%3Aintegration%2Fshopee-workspaces) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/database-tests.yml?query=branch%3Aintegration%2Fshopee-workspaces) no SHA da PR. Sem alteração da produção.

## Histórico da PR #22

## Current operational snapshot — 2026-12-19

> Esta é a seção operacional vigente. Entradas mais antigas abaixo são histórico e podem descrever estados anteriores; não as use como estado atual sem verificar o commit/CI.

- Repositório: conexaworld-cyber/luminar-platform.
- PR ativa: [#22 — home pública e visões gerais dos hubs](https://github.com/conexaworld-cyber/luminar-platform/pull/22).
- Branch: feat/premium-home-experience.
- O código funcional foi validado por Quality e Database Tests no commit dc2ac0768f1d301d00ca3a1113712ab2d07eb256; os commits posteriores deste conjunto são exclusivamente documentais.
- PR #22 permanece aberta, com preview automático, sem merge ou publicação em produção.
- Quality [#50567711210](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50567711210) passou: npm ci, TypeScript, ESLint, unit tests, build, Chromium, Playwright E2E e upload de evidências.
- Database Tests [#50567711174](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50567711174) passou: Supabase local isolado, CLI 3.6.0, inicialização da stack, reconstrução completa pelas migrações versionadas, pgTAP e encerramento da stack.
- Nenhum dos dois workflows acessa o Supabase hospedado. O sucesso da CI local não significa que as migrations branch-only foram aplicadas remotamente.
- A PR contém o refinamento da home pública, overview do Seller/Afiliado, estrutura inicial do Estúdio de Conteúdo Afiliado e melhorias do Catálogo Seller/campos logísticos.
- O Catálogo Seller já possui server actions para consulta/listagem/criação/edição e detalhes; writes usam RPCs que validam usuário confirmado, aceite legal, membership ativa, role e entitlement Seller dentro da transação. A próxima etapa é provar o caminho autenticado completo via Supabase local e Playwright/integração, incluindo casos negativos.
- O teste pgTAP do CRUD Seller agora cobre também arquivamento por status, preservando o registro em vez de hard-delete.
- O Estúdio de Conteúdo Afiliado é apenas estrutura de interface/briefing. Não há geração real de imagem/vídeo, integração de modelo, reserva de créditos ou chamada paga.
- Shopee Affiliate Open API e Shopee Seller Open Platform são integrações e credenciais distintas. Credenciais Affiliate não provam que Seller OAuth esteja conectado nem que a busca de afiliados esteja liberada. O release gate do Garimpo permanece fechado até validação técnica, comercial e de entitlement.
- Auth hospedado e aceite legal continuam protegidos por flags desligadas; minutas legais ainda são draft e não aprovadas. Não declarar signup/confirmation live como pronto.
- A Vercel Preview anteriormente retornou build-rate-limit; não foi feito upgrade. Não iniciar builds/deploys desnecessários.
- Não foram feitas alterações remotas de Supabase, secrets, variáveis, Auth, migrations hospedadas, merge ou deploy neste incremento.

### Verificação cruzada de 19/12/2026

- O [preview](https://luminar-platform-eyak5gzu9-conexa-ia.vercel.app) do commit `c2dc7fe45768a221bf4493cbf0ef0c36f7191469` respondeu 200 com título esperado em /, /seller, /affiliate, /seller/products, /affiliate/studio e /affiliate/shopee/garimpo. A comparação com dc2ac07 contém somente documentação. O check da Vercel em dc2ac07 registrou limite de builds.
- PR #20 separada, em rascunho. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50569254919) em `759641d520cee884e53ad948dc2fc71a62fcfae9` passou com 230 testes unitários e 33 de navegador. Diagnóstico limitado a código numérico seguro e mensagem local em caso de erro. Sem chamada comercial real.
- Supabase hospedado em consulta de leitura. RLS ativo em 26 de 26 tabelas públicas. Quatro versões de migração divergem do Git apesar dos nomes coincidentes (liquidação de créditos, credenciais privadas, planos e duração de vídeo). Conferir SQL e histórico antes de aplicar mudanças. Não reaplicar por timestamp.
- Resend com mail.shiqi.com.br verificado. Nenhum envio real nesta revisão.

### Próximas tarefas imediatas

1. Criar fixture/seed exclusivamente local para usuários sintéticos confirmados, documentos legais publicados de teste, acceptances, memberships e entitlements Seller.
2. Configurar um caminho de teste autenticado que aponte explicitamente para o Supabase local; validar sessão/cookies e garantir que nenhuma variável de teste possa apontar para produção.
3. Testar listagem e detalhe, criação, edição e arquivamento através das Server Actions/RPCs reais.
4. Cobrir bloqueios e isolamento: usuário anônimo/não confirmado, legal ausente, membership ausente/suspensa, analyst, entitlement suspenso, cross-workspace, SKU duplicado e input inválido.
5. Rodar Database Tests e Quality completos no mesmo HEAD; corrigir até ambos verdes.
6. Só depois da validação, preparar a próxima entrega funcional; não mesclar nem implantar sem autorização.

## Histórico

Atualizado em 2026-12-18.

## Release atual — PR #11 (2026-12-18)

> Esta seção é a referência operacional mais recente. Os registros de incrementos mais antigos abaixo preservam o histórico e não substituem este estado.

- PR #11 (`feat(auth): add scanner-safe confirmation emails and Resend setup`) foi integrada. Commit de merge em `main`: `d6964d542bb239173fa4f9915c9a96ab8425f800`. A branch de trabalho `fix/affiliate-analyst-credit-authorization` foi sincronizada até esse commit sem force-push.
- Vercel Production: deployment `dpl_24WJHJwRALnQKydphnrwaBtQv8zj`, SHA exato do merge, estado `READY`; alias canônico `https://luminar-platform-app.vercel.app`.
- Smoke tests de produção: `/auth/email-link` HTTP 200, sem CTA de confirmação para link ausente, com `Cache-Control: private, no-store` e `Referrer-Policy: no-referrer`; `/seller/products` HTTP 200.
- Preview do commit de PR #11 também ficou `READY` e foi validada antes do merge.
- CI pós-merge: Quality #302 passou (TypeScript, ESLint, unit, build, Chromium e E2E); Database Tests #70 passou (stack local isolada, reconstrução de todas as migrations versionadas, pgTAP e limpeza). Os gates pré-merge também passaram: Quality #301 e Database Tests #69.
- O incremento adiciona templates de confirmação/recuperação e a intersticial anti-scanner `/auth/email-link`. A abertura da página não consome o token; um link validado exige ação explícita do usuário.
- O domínio `mail.shiqi.com.br` segue verificado no Resend em `sa-east-1`, com envio habilitado e tracking de abertura/clique desativado. SMTP/From, Site URL, Redirect URLs e templates ainda não foram aplicados ao Supabase; nenhum e-mail real foi enviado e nenhuma API key nova foi criada.
- O Production Vercel ainda não tem `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e `NEXT_PUBLIC_SITE_URL`. As flags `LUMINAR_AUTH_ENABLED` e `LUMINAR_LEGAL_CONSENT_READY` seguem desligadas; as minutas legais seguem em draft e não publicadas.
- PR #11 não contém migration de banco. Nenhuma migration hospedada, configuração Auth/SMTP, variável de ambiente, segredo ou flag foi alterada neste release. A migration existente de importação CSV permanece aplicada conforme o histórico operacional; o gate de importação continua fechado.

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


### Garimpo — catálogo persistente (piloto Preview)
- Proposta de cache privado por consulta/página, identificador SHA-256 segregado por usuário/workspace/App ID/ambiente, apenas ofertas normalizadas sem atribuição compartilhada. Reuso por 5 minutos; fallback em falhas transitórias por no máximo 24 horas desde a consulta original. UI exibe data e hora originais.
- A proposta SQL é testada no banco isolado; não representa aplicação hospedada. Antes de habilitar no banco compartilhado, validar pgTAP e configurar purga periódica das linhas expiradas (leitura já bloqueia após 24h); confirmar condições de retenção do provedor. Sem mudanças de créditos, produção ou credenciais.
