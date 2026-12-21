# task.md — Luminar: quadro de tarefas e continuidade

**Validação do código `69ff847c84ba1381ddb18382cd8b75b582bd762d` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50723330517) aprovado (459 pgTAP, 15 novos; regressão Auth/CRUD/favoritos aprovada; 3 pares de solicitações com contenção real de locks e 1 par de claims simultâneos, apenas 1 aquisição, quota/saldo/ledger invariantes, expiração sem redespacho e gate fechado bloqueia despacho); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50723331607) aprovado (338 unitários, 46 E2E, lint 0 erros/2 avisos, tipos/build); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50723330445) aprovado no runner. [Preview READY](https://luminar-platform-mrrnl2wy2-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. PR #23 aberta; nenhum worker externo, migração hospedada, preço ativo hospedado, provider, liquidação ou merge. Próximo: captura/estorno vinculados à reserva/job e provas verificáveis do resultado, integração de estado e reconciliação; revisar retenção e gerar migração local somente posteriormente.

**Fila durável e concorrência de mídia • 21/12/2026 · PR #23:** a linha privada reserved criada junto à reserva é a fila transacional (sem gravação extra). Claim trusted-only por chave/revisão, valida sessão original/membership/entitlement/aceites/gate/preço/quota e reserva original; entrega token e lease de 5 minutos escolhida provisoriamente. Apenas um claim, sem redespacho após expiração: estado reconciliation_required mantém reserva. Se elegibilidade revogada antes do claim, vai a release_pending sem despacho/estorno automático. 15 novas assertions pgTAP e teste CI com duas conexões independentes comprovando espera simultânea em locks para duplicata, conflito de payload, disputa de saldo e claim. Propostas apenas em banco descartável; nenhum worker externo, liquidação, geração, custo ou migração hospedados. Próximo: fluxo de captura/estorno ligado ao job e comprovação de resultado, tratamento de callbacks e recuperação de pendências; depois biblioteca e provedor.

**Validação do código `b218024a201ada727cb33b19c19c371d4fe21f31` (21/12/2026):** [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50722311261) aprovado (444 pgTAP, 35 novos; regressão Auth/CRUD/favoritos aprovada); [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50722311214) aprovado (338 unitários, 46 E2E, lint sem erros/2 avisos, tipos/build); [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50722311191) aprovado no runner. [Preview READY](https://luminar-platform-4h1c2z47u-conexa-ia.vercel.app/affiliate/studio) sem mudança visual. PR #23 aberta; SQL proposta revertida, nenhuma migração hospedada, preço, gate, worker, aquisição ou merge. Próximo: teste simultâneo real, fila durável/claim, liquidação vinculada e revisão de retenção antes de gerar migração via CLI; não usar serviço pago nem alterar banco hospedado.

**Jobs de mídia e reserva atômica • 21/12/2026 · PR #23:** proposta SQL `supabase/proposals/media_generation_jobs.sql` + 35 assertions pgTAP em transação revertida, sem migração. Tabela privada, gate desligado, entrada trusted-only com sessão/titular/membership gravável, entitlement/aceites atuais, preço e quota ativos. Lock do entitlement serializa criação por workspace; identidade e fingerprint iguais ao contrato TypeScript. Job, reserva, ledger e quota confirmados ou revertidos juntos; replay não cobra novamente, conflito não adota reserva órfã. A proposta revoga reserva solta autenticada apenas dentro do teste. Não há UI, worker, captura/estorno vinculados ao job, armazenamento de mídia ou acesso hospedado. Próximo: testar simultaneidade real e completar outbox/claim e liquidação; revisar retenção e gerar migração via CLI fixada somente depois. Links Shopee seguem pausados.

**Validação do código `d9557eb812abcbd8c3f5ca6f2262885c87ce898f` (21/12/2026):** [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465966) aprovado (338 unitários, 33 novos, 46 E2E, lint sem erros/2 avisos, tipos e build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465807) aprovado em ambiente isolado; [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465756) aprovado em runner, não instalação local. [Preview READY](https://luminar-platform-l14rghfau-conexa-ia.vercel.app/affiliate/studio), sem mudança visual. PR #23 aberta, nenhuma migração hospedada, preços, flags, chamada externa ou merge. Próximo: persistência e reserva vinculadas atomicamente em banco local.

**Contrato de geração de mídia • 21/12/2026 · PR #23:** implementado `src/lib/affiliate/media-generation-job.ts` (preparação e máquina de estados puras), com identidade SHA-256 por workspace/titular/chave, fingerprint do pedido normalizado, catálogo de ações existente; vídeo de 8s/9:16, sem preço no cliente. Exige reserva confirmada antes do despacho, resultado privado verificado antes de captura e comprovante de liquidação antes do estado terminal. Timeout incerto exige reconciliação; não reenvia nem estorna automaticamente. Testes de contrato adicionados; sem endpoint, worker, integração, migração, persistência, cobrança ou alteração da interface. Preços e flags permanecem fechados. Próximo: persistir jobs e outbox/ledger em transação atômica local e verificar isolamento, concorrência e reconciliação antes de integrar provedores. Links reais seguem pausados. Etapa anterior no SHA `997d9bb`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506345) 305 unitários/46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506374) e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506375) aprovados.

**Estúdio de Conteúdo • 21/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23):** briefing editorial local para vídeo, imagem e legenda, com canal, benefício, estrutura sugerida, cópia e download TXT; alterações invalidam a saída anterior. Sem modelo, banco, publicação, mídia gerada ou cobrança. Preview do código `7ec0a49` verificado na Vercel. A validação de links reais permanece pausada a pedido do titular até acesso à conta proprietária da API existente; não cadastrar nova chave. Próxima etapa independente: contrato de geração de mídia e reserva idempotente, mantendo provedor, preços e flags desligados até autorização e validação. Regra: somente imagens/vídeos de afiliados Shopee podem consumir créditos.

## Retomada rápida • 20/12/2026

- Links individuais e OpenDesign • 20/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `36d1aef0039ab62963f8842036815df6f0b18a54`. Releitura do Vault após a reautorização bloqueia credencial alterada/removida (inclusive App ID ou segredo alterados com mesmo timestamp), sem repetir mutação. Testes sintéticos de dois titulares verificam assinaturas independentes do mesmo produto, links distintos, bloqueio cruzado de workspace, ausência de fallback para API de descoberta e quatro casos de rotação/revogação. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50718162897) aprovado (301 unitários, 44 E2E, lint/types/build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50718162922) aprovado. [OpenDesign CLI smoke](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50718162916) aprovado: fonte oficial fixada em ed27ee546ea8a3a99e8842dbf118c4ecce8073e1, Node 24/pnpm 10.33.2, install/build, CLI --help e mcp install codex --print; isso comprova a CLI no runner, não instalação local ou servidor MCP ativo. Download TLS falhou no executor; nenhuma desativação de TLS. ECC verification-loop aplicado via CI e revisão focada; nenhuma mudança de UI. [Preview READY](https://luminar-platform-hy218x4bo-conexa-ia.vercel.app/affiliate/shopee/garimpo), sem alteração de busca já validada. Usuário confirmou acesso à conta titular mas só poderá entrar no portal no trabalho amanhã; não solicitar nova API, senha ou segredo no chat. Próximo: confirmar conta proprietária e evidência oficial de vínculo/atribuição, testar geração real exclusivamente no escopo autorizado, manter gate hospedado fechado até comprovação. Sem chamada real de geração, mudanças no banco hospedado ou merge. Créditos apenas para geração de imagens/vídeos Shopee Afiliado.

- Garimpo — filtros, paginação, BRL e isolamento • 20/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `fe00a99fe3bbf701d6c94af43f46018984636564`. Formatação monetária em 2 casas nas ofertas, comparação e projeção, preservando precisão original para filtro/ordenação/simulação; testes de atribuição adicionais bloqueiam troca de usuário e revogação de capability antes da chamada. [Preview READY](https://luminar-platform-ajnlbgrju-conexa-ia.vercel.app/affiliate/shopee/garimpo): busca oficial fone bluetooth com API existente (12 ofertas na página 1 e 12 distintas na página 2; retorno à página 1 restaurou a mesma sequência), preço máximo R$ 100 (6/12), ordenação crescente por preço e decrescente por comissão, filtro combinado 50 vendas/R$ 10/avaliação ≥ 4 (3/12 ordenadas por vendas), comparação de 2 ofertas e centavos conferidos (14,5167 → R$ 14,52). [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50716945706) aprovado: 296 unitários, 44 E2E, lint, types, build; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50716945722) aprovado. ECC verification-loop e Open Design web-design-guidelines disponíveis e seguidos no escopo (sem CLI Open Design; revisão do diff e UI focada, não auditoria visual completa). Sem nova API, alteração de segredo, consumo de créditos para busca, migração hospedada ou merge. Próximo: comprovação segura da atribuição individual pelo provedor e teste real de geração somente para conta titular validada; credencial compartilhada serve à descoberta, não atribuição a terceiros. A liberação pública continua fechada.

- Validação real do Garimpo • 20/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `5733114c40b23ad2e99be56f5011906dba883071`. A conta consultada anteriormente no portal não é a associada à API existente na Vercel. Reutilizar as credenciais já configuradas, sem criar outra API. [Preview](https://luminar-platform-kgdjvth7w-conexa-ia.vercel.app/affiliate/shopee/garimpo): busca real `fone bluetooth` retornou 12/12 ofertas da API brasileira, com preços BRL, estimativas de comissão, vendas, avaliações, links canônicos sem atribuição e próxima página disponível. Nenhuma geração de link, alteração de segredo ou banco hospedado, merge ou promoção a produção. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027634) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027512) já aprovados para esse código. Busca permanece sem créditos; apenas mídia Shopee Afiliado pode consumi-los. Próximo: validar paginação/filtros, arredondamento visual de valores monetários e fluxo de atribuição individual; sucesso da consulta não comprova titularidade ou autorização de gerar links para terceiros. Não há pendência de solicitar nova API para descoberta.

- Revisão do contrato oficial Shopee · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `5733114c40b23ad2e99be56f5011906dba883071`. Documentação autenticada consultada em 20/12/2026: [API List](https://affiliate.shopee.com.br/open_api/list), [produto](https://affiliate.shopee.com.br/open_api/list?type=product_offer), [link](https://affiliate.shopee.com.br/open_api/list?type=short_link), [autenticação](https://affiliate.shopee.com.br/open_api/document?type=authentication) e [overview](https://affiliate.shopee.com.br/open_api/document?type=overview). A busca por keyword não deve combinar listType/matchId; corrigida query e diagnóstico. IDs Int64 preservados como strings; números imprecisos rejeitados. Taxa máxima decimal convertida para pontos percentuais (0,123 = 12,3%), preço/comissão em moeda local BRL; início/fim referem-se à oferta e não à janela de vendas (segue desconhecida). Índice experimental continua fechado. Documentação confirma assinatura e generateShortLink, limite geral de 8.000 chamadas/hora, mas não lista endpoint de identidade/titularidade nem prova de escopo/vínculo do ID afiliado. O portal da conta autenticada indica que Open API ainda não foi liberada; [formulário oficial de solicitação](https://help.shopee.com.br/portal/webform/bbce78695c364ba18c9cbceb74ec9091) incluído na seção de preparação. Não foi feita solicitação, geração real de link ou alteração em produção/banco hospedado. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027634) aprovado (293 unitários e 44 E2E), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50693027512) aprovado. [Preview READY](https://luminar-platform-kgdjvth7w-conexa-ia.vercel.app/affiliate/shopee/garimpo). Próximo: aprovação do acesso pela Shopee, confirmar com provedor procedimento oficial de vínculo de conta/capability, revisar revogação e quota, e testar com credenciais individuais em ambiente protegido; não presumir identidade a partir de query assinada. Créditos restritos à mídia Shopee Afiliado.

- Onboarding de conta Shopee Afiliado · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `e2302a0a1471b2c6910fdc8b11668de2405a10e5`. Proposta SQL fora das migrations, composta apenas em transação pgTAP revertida: RPC trusted-only revalida sessão existente, usuário confirmado, titular do workspace pessoal, membership owner, entitlement e aceites; verifica formato/validade temporal da prova fornecida pelo backend, vincula uma conta e App ID exclusivos com chaves únicas, separa namespace Seller/Afiliado e grava conexão, Vault e capability exata atomicamente. Nenhum caminho de cadastro real, credencial real, quota ativa ou consumo de créditos; rotação, revogação/transferência e retenção pendentes. Teste de quota independente com política sintética (2/minuto, não comercial). [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50691588186) aprovado (291 unitários, 44 E2E, lint/type/build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50691588107) aprovado: 16 arquivos / 409 assertions (32 novas), duas contas sintéticas, bloqueios de sessão alheia, usuário não confirmado, falta de aceite, vínculo duplicado, isolamento Vault e preservação Seller; regressão Auth/CRUD/favoritos local. Corrigidos os erros da expressão regular PostgreSQL e da primeira edição do SQL nas rodadas anteriores; SHA final verde. [Preview READY](https://luminar-platform-r5p4mi0ff-conexa-ia.vercel.app/affiliate/shopee/garimpo) inclui seção de preparação com portal oficial e aviso de bloqueio, conferida no navegador no SHA de UI anterior `f4c328d` e em E2E mobile. Não houve migração hospedada, merge ou geração de link real. Próximo: obter documentação oficial da área Abrir API do portal de afiliados, confirmar se há operação de identidade/escopo (sucesso de busca não é prova); se não houver, projetar método oficial alternativo sem assumir titularidade. Nunca solicitar App ID/secret por chat. Revisar e implementar verificador real, quota aprovada, ciclo de revogação/rotação, fluxo Auth protegido e teste com conta autorizada antes de aprovar implantação.

- Links individuais Shopee · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `f649d0e992669c5eeeca7fe06dc2f7dffd5bd252`. Busca normal e interna descartam a atribuição da credencial global e expõem apenas URL canônica construída de IDs numéricos. Ação de geração exige sessão confirmada, aceite legal, plano, workspace pessoal do titular, conexão Shopee ativa e única com capability `affiliate.shopee.link.generate`, quota independente e credencial Vault vinculada ao usuário, conta externa e instante de validação; revalida autorização antes da mutação, valida domínio do resultado e não repete a mutação. Sem uso de carteira/créditos. A UI prevê gerar, abrir e copiar apenas quando gate local ativo; no hosted, exibe aviso e mantém a ação fechada. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50690022061) passou (291 unitários / 37 arquivos, 43 E2E Chromium, TypeScript, ESLint e build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50690022004) passou (pgTAP e regressão Auth/CRUD/favoritos local). [Preview READY](https://luminar-platform-63g1m26oh-conexa-ia.vercel.app/affiliate/shopee/garimpo) conferido no navegador: aviso visível, modo prévia interna, geração indisponível. Não houve geração real, mudança de schema hospedado, liberação comercial ou merge. Próximo: onboarding seguro de conta Afiliado com verificação oficial de titularidade/escopo, quota específica, testes de isolamento com duas contas e credenciais sintéticas e validação do contrato GraphQL/URL com provedor antes de qualquer abertura hospedada; retenção de favoritos continua pendente.

- Favoritos autenticados do Garimpo · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `3c6f5d2d73a29dce6312da438fc7b1c586679038`. Server Actions list/set usam sessão SSR, filtro próprio por usuário/workspace, validação estrita de IDs, estado desejado idempotente e revalidação no RPC; recusam workspace que mudou. Painel lista referências por ID (sem inventar detalhes), permite remover e recarregar; ação de salvar conectada à oferta quando a busca e o modo local estiverem ativos. Gate exige GitHub Actions, flag do teste descartável, URLs loopback exatas, Auth habilitado e ausência de Vercel. Não há caminho de ativação hospedada por flag. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688910309) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688910307) aprovados: 15 arquivos pgTAP / 377 assertions, duas contas + duas sessões da mesma conta, corrida de duplicação e 23 requisições concorrentes (19 adicionais aceitas, 4 negadas após limite de 20), isolamento no mesmo workspace e entre workspaces, remoção e reuso de slot; nenhum saldo/reserva/ledger. Chromium local autenticado comprovou referência persistida após reload, remoção e reload vazio, além de cadastro, recuperação e CRUD Seller sem regressão. Busca real e botão de salvar da oferta não executados no modo local (API comercial continua bloqueada). [Preview READY](https://luminar-platform-iaec3d69t-conexa-ia.vercel.app/affiliate/shopee/garimpo) mantém seleção temporária; nenhuma alteração no banco hospedado, produção ou créditos. Próximo passo: planejar/validar geração de links com associação de credencial à conta afiliada, sem usar credencial compartilhada para atribuição; persistência real depende de revisão de retenção/termos, hidratação de ofertas e migração autorizada.

- Favoritos autenticados do Garimpo · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `2bf0aa268bcafa2ebb1435c36776e15761d39cf6`. Fundação SQL em `supabase/proposals/affiliate_favorites.sql`, fora das migrations e sem integração com UI: tabela mínima de IDs Shopee por usuário/workspace (sem snapshots, links ou créditos); RLS, SELECT próprio, RPC invoker com autorização interna, limites de 20 por slots únicos, operações idempotentes e locks de conta/membership/entitlement/documentos. A CI compõe a proposta e testes numa transação pgTAP revertida: 38 novas assertions, 377 no total. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688074823) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688074840) aprovados, inclusive regressão Seller/Auth local. [Preview READY](https://luminar-platform-2mnu96p1c-conexa-ia.vercel.app/affiliate/shopee/garimpo) sem alteração funcional do frontend: favoritos seguem temporários. A concorrência é protegida por constraint e locks, mas teste com sessões simultâneas e CRUD autenticado via PostgREST ainda pendentes. Nenhum SQL foi executado no Supabase hospedado; não ativar a proposta como migração antes de revisão de retenção/termos Shopee, ciclo de remoção de membership e autorização expressa. Próxima etapa: contrato de listagem/atualização de dados reais e teste concorrente local, seguidos da integração da UI autenticada atrás dos gates.

- Garimpo na [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23) · diagnóstico de um item confirmou autenticação (1 oferta em 4548 ms); a busca de 12 itens havia retornado GraphQL 10000. No preview, uma busca nova pode negociar uma única tentativa com página de 1 oferta após esse erro específico, mantendo o tamanho nas páginas subsequentes e exibindo aviso. Não repetir recusas de assinatura, permissão ou limite, nem mudar tamanho no meio da paginação. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50687292218) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50687292243) aprovados no código `eb3b86daf333dc395f9a582b93b4c99f855aaaa2`. [Preview READY](https://luminar-platform-14nm5p0kq-conexa-ia.vercel.app/affiliate/shopee/garimpo): duas páginas de 12 ofertas reais de fone Bluetooth, favorito preservado, três ofertas comparadas entre páginas, quarto botão bloqueado, tabela revisada visualmente e envio ao Estúdio com briefing organizado. Busca de regressão “fone” também retornou 12. O fallback de um item passou em testes simulados; nas consultas reais posteriores, a página normal funcionou, portanto não foi acionado. Causa raiz do 10000 ainda não confirmada. Sem alteração de banco hospedado, credenciais, flags comerciais, produção ou créditos. Favoritos continuam somente em memória. Próximo passo: revisar retenção e direitos de armazenamento da Shopee antes da persistência autenticada (ver plano do Garimpo); preparar validação de links oficiais sem atribuição indevida.

- Garimpo na [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23) · filtros de preço inicial, vendas, comissão por venda e avaliação na página atual. A simulação compara cada oferta com o custo total, as vendas previstas pelo usuário e a meta de lucro. O cálculo ocorre no navegador, sem créditos. Código `0f2660dc7177fbe6c27e796cc7ccab007f3ea0df` aprovado em [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50684716185) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50684716180). Próxima validação antes de abrir o acesso comercial — sessão de afiliado sem carteira.

- [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23) aberta em `integration/shopee-workspaces`. [Preview protegido](https://luminar-platform-app-git-integration-shopee-wo-bca88a-conexa-ia.vercel.app).
- [Garimpo Shopee](https://luminar-platform-app-git-integration-shopee-wo-bca88a-conexa-ia.vercel.app/affiliate/shopee/garimpo) ativo no preview protegido. Validada a busca real com paginação e filtros. [Resultados e limites](docs/DEVELOPMENT_STATUS.md). Somente a geração de imagens e vídeos do Afiliado Shopee usa créditos. Seller, demais marketplaces e todas as outras operações, inclusive Garimpo e paginação, independem de saldo. Validar o acesso comercial sem carteira após as aprovações.
- A migração `20261220214054_scope_credits_to_shopee_affiliate_media.sql` foi aplicada e verificada somente no projeto compartilhado de preview. Substitui o nome provisório 20261220165000 com o mesmo SQL. A base compartilhada usa uma migração consolidada própria. Não repetir a aplicação. Os três preços de geração seguem inativos. Nenhuma reserva ou movimentação foi criada. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50648774822) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50648774860) aprovaram a regra no commit bac682f4e81fe51021abc64e667aeaa80c7197f4.
- Código anterior validado em `d539a7be9e8aa799e509284435bb64a9267f36b4`. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50646444191) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50646444206) passaram. Validados em CI os 10 cenários de renderização Go e, separadamente, cadastro, recuperação e isolamento Seller com Supabase local. Consulta real anterior da Shopee aprovada no preview.
- SMTP ativo no Supabase compartilhado. Retorno do preview permitido. Segredos administrativos novos restritos à branch na Vercel. Cadastro e aceite continuam desativados na aplicação hospedada.
- [Revisão de Termos e Privacidade](docs/legal/REVISAO_PREVIEW.md) e [modelos propostos](docs/legal/LEGAL_REVIEW_BRIEF.md) preparados. Na v5 privada, o responsável aprovou o endereço comercial com o CNPJ atual. Reavaliar se houver troca de CNPJ. A v6 privada propõe condições de teste fechado e critérios de conservação. As dez políticas de retenção aguardam revisão. Conferir CCMEI e concluir revisão jurídica antes de publicar. Fluxo real hospedado pendente. Não alterar o Site URL compartilhado.
- Para retomar em nova conversa, usar AGENTS.md e esta seção. As prioridades da PR #22 abaixo são históricas.

## Integração em desenvolvimento — integration/shopee-workspaces

Esta branch reúne as PRs [#20](https://github.com/conexaworld-cyber/luminar-platform/pull/20) (`759641d520cee884e53ad948dc2fc71a62fcfae9`) e [#22](https://github.com/conexaworld-cyber/luminar-platform/pull/22) (`b3c84e8314cbbd454ab0b8e6f236a76602cdfb86`). O layout dos hubs usa a disponibilidade por marketplace e perfil. Garimpo e Estúdio continuam em prévia. Nenhum acesso comercial foi liberado.

Quatro migrações receberam os identificadores já presentes no histórico hospedado, preservando os blobs SQL e a ordem. Não reaplicar as versões antigas. Validar em banco local descartável. Em outros ambientes já inicializados, comparar o histórico antes de qualquer sincronização.

Os resultados individuais abaixo pertencem às branches de origem. Para esta integração, verificar [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/quality.yml?query=branch%3Aintegration%2Fshopee-workspaces) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/database-tests.yml?query=branch%3Aintegration%2Fshopee-workspaces) no SHA da PR. Sem alteração da produção.

## Histórico da PR #22

**Atualizado:** 19/12/2026  
**PR de trabalho:** #22 — https://github.com/conexaworld-cyber/luminar-platform/pull/22  
**Branch:** feat/premium-home-experience  
**Último head de código com CI verde:** dc2ac0768f1d301d00ca3a1113712ab2d07eb256

> Leia primeiro docs/PROJECT_BRIEF.md e AGENTS.md. Este arquivo é o quadro operacional de continuidade, não substitui arquitetura, ADRs ou briefs de cada funcionalidade.

## 1. Situação atual

### Gates verdes no head de código acima
- [x] Quality #50567711210: npm ci, TypeScript, ESLint, testes unitários, build de produção, Chromium, Playwright E2E e upload de evidências.
- [x] Database Tests #50567711174: stack Supabase local isolada, Supabase CLI 3.6.0, rebuild completo a partir das migrations, pgTAP e shutdown.
- [x] Playwright E2E concluído com sucesso.
- [x] pgTAP Seller cobre criação/edição transacional, isolamento, membership/role, aceite legal, entitlement e arquivamento lógico.
- [x] Nenhum dos workflows acessou o Supabase hospedado.

Links:
- [Quality run](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50567711210)
- [Database Tests run](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50567711174)
- [PR #22](https://github.com/conexaworld-cyber/luminar-platform/pull/22)

### Estado da entrega
- PR #22 está aberta e não mesclada.
- [Preview verificado](https://luminar-platform-eyak5gzu9-conexa-ia.vercel.app) em c2dc7fe, sem diferença de código até dc2ac07.
- A Vercel Preview encontrou limite de builds do plano em execução anterior; não fazer upgrade nem tentar builds sem necessidade.
- Auth hospedado e consentimento legal continuam desabilitados.
- Minutas legais seguem draft.
- Garimpo Shopee não está liberado para consultas comerciais reais.
- Estúdio Afiliado é apenas interface/briefing; não gera mídia nem consome créditos.
- Nenhuma migration branch-only deve ser aplicada no Supabase hospedado nesta etapa.

## 2. Entregas concluídas

### Produto e UX
- [x] Home pública redesenhada com direção de arte própria Luminar.
- [x] Visão geral Luminar Seller e Luminar Afiliado atualizadas.
- [x] Shopee destacada como primeiro foco; Mercado Livre, Amazon, SHEIN e AliExpress identificados como “Em breve”.
- [x] Estados de prévia, integração não conectada e módulos em desenvolvimento explícitos.
- [x] Nenhuma métrica comercial fictícia.
- [x] Shell dos hubs responsivo e navegação contextual.
- [x] Estrutura inicial do Estúdio de Conteúdo Afiliado em /affiliate/studio, sem chamadas reais de IA.
- [x] Catálogo Seller com busca, filtros, cadastro/edição e detalhes.
- [x] Campos de produto incluem GTIN/EAN e dimensões/peso; campos logísticos ficam agrupados para reduzir ruído visual.

### Seller backend e banco
- [x] Modelo canônico para produtos, marketplace connections, listings e eventos de sincronização.
- [x] RLS e grants mínimos; authenticated não recebe INSERT/UPDATE direto nas tabelas canônicas.
- [x] Listagem e detalhe usam sessão autenticada e escopo de workspace.
- [x] Server Actions de criação e edição validam input e contexto de acesso.
- [x] RPCs de escrita verificam usuário confirmado, aceite legal, membership ativa, role e entitlement Seller dentro da transação.
- [x] Workspace selecionado é apenas seletor; o banco revalida membership.
- [x] Perfil analyst não pode gravar.
- [x] Arquivamento muda status e preserva histórico.
- [x] pgTAP cobre os principais cenários positivos e negativos de autorização.
- [x] Supabase local/pgTAP automatizados na CI.

### Engenharia e validação
- [x] TypeScript, ESLint, unit, build e Playwright E2E verdes no Quality #50567711210.
- [x] Rebuild local de todas as migrations e pgTAP verdes no Database Tests #50567711174.
- [x] Supabase CLI fixada em 3.6.0 e PostgreSQL local 17.

## 3. Próxima tarefa — prioridade máxima

**Implementar testes autenticados de ponta a ponta do CRUD Seller contra Supabase local.**

Não confundir os testes pgTAP atuais com E2E autenticado HTTP. pgTAP configura claims/roles sintéticos no PostgreSQL para testar regras e RPCs; ainda falta provar o fluxo completo da aplicação com sessão/cookies reais emitidos pelo Supabase local.

### Passos
- [ ] Inspecionar configuração do Playwright, workflows, Supabase local, Auth server actions e helpers existentes antes de codificar.
- [ ] Criar fixtures locais isoladas: dois usuários sintéticos confirmados, legal docs de teste publicados, acceptances independentes, workspaces/memberships e entitlements Seller.
- [ ] Criar mecanismo de login de teste via Supabase Auth local (ou API oficial local) e capturar sessão/cookies reais; não forjar cookie de aplicação.
- [ ] Garantir que os testes falhem se SUPABASE_URL ou project ref não for local. Bloquear explicitamente hosts de produção.
- [ ] Executar a jornada real: login → Seller → listar → abrir detalhe → criar produto → editar → arquivar.
- [ ] Validar que o produto arquivado permanece consultável com status archived e não é hard-deleted.
- [ ] Validar isolamento: usuário A não consegue listar, abrir, editar ou arquivar produto do workspace B.
- [ ] Validar negativos: não autenticado, e-mail não confirmado, aceite legal ausente, membership suspensa/ausente, analyst, entitlement suspenso/ausente, SKU duplicado, input inválido e workspace spoofing.
- [ ] Garantir cleanup local dos dados de teste sem afetar dados externos.
- [ ] Rodar Database Tests + Quality no mesmo HEAD e revisar evidências Playwright.

### Critérios de aceite
- Toda operação de escrita passa pela Server Action/RPC real; nenhum bypass de service_role no caminho normal.
- A sessão usada foi criada pelo Supabase local, não por cookie inventado.
- Isolamento cross-workspace confirmado na UI e no banco.
- Casos negativos não alteram dados.
- Rebuild completo + pgTAP + Playwright + Quality passam no mesmo commit.
- Nenhuma alteração no Supabase hospedado, Vercel Production, secrets, Auth remoto ou migrations remotas.

## 4. Próximas tarefas após o gate autenticado

1. Rever os resultados e a UX do Catálogo Seller com dados sintéticos reais de teste.
2. Validar conector Seller Shopee e seus escopos oficiais separadamente do programa Affiliate.
3. Definir KMS/secret manager e desenho de credenciais OAuth cifradas.
4. Definir billing, entitlements, créditos, ledger e reserva/captura/estorno atômicos.
5. Confirmar campos e permissões da Shopee Affiliate Open API; liberar Garimpo só após contrato e entitlement.
6. Aprovar modelos, custos, limites e política de conteúdo antes de ativar geração no Estúdio.
7. Mapear e implementar Mercado Livre, Amazon, SHEIN e AliExpress individualmente.
8. Implementar filas/workers, retries, idempotência e observabilidade.

## 5. Bloqueios que não devem ser contornados

- Auth hospedado: flags desligadas.
- Legal: Termos/Privacidade draft, sem aprovação e sem publicação.
- SMTP/redirects/validação com mailbox real: pendentes.
- Garimpo Shopee: release gate fechado; credenciais não equivalem a liberação funcional.
- Seller marketplace OAuth: não assumir conectado.
- KMS/secret manager: seleção e desenho pendentes antes de armazenar tokens.
- Billing e créditos comerciais: não assumir planos/preços/limites aprovados.
- Vercel: build-rate-limit apareceu na Preview; evitar builds/upgrade desnecessários.
- Merge/deploy: exigem autorização explícita.

## 6. Regras de trabalho

- Seguir o modo econômico de AGENTS.md e a retomada rápida acima.
- Confirmar branch, HEAD, PR e CI antes de cada incremento.
- Ler docs/DATABASE_TESTING.md, docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md e os ADRs relevantes antes de migrations.
- Não aplicar migration remota durante testes locais.
- Não guardar secrets em Git ou logs.
- Não criar dados de demonstração na UI.
- Atualizar task.md, README.md e docs/DEVELOPMENT_STATUS.md a cada entrega substancial.
- Documentar SHA, workflows e resultado real; nunca dizer “verde” com job ainda em execução.
- Não fazer merge, deploy, upgrade de plano ou alteração remota sem pedido explícito.
