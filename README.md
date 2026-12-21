# Luminar Platform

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

Garimpo na [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23) · filtros de preço inicial, vendas, comissão por venda e avaliação na página atual. A simulação compara cada oferta com o custo total, as vendas previstas pelo usuário e a meta de lucro. O cálculo ocorre no navegador, sem créditos.

Somente a geração de imagens e vídeos do Afiliado Shopee usa créditos. Seller, demais marketplaces e todas as outras operações, inclusive Garimpo e paginação, independem de saldo.

[Garimpo Shopee](https://luminar-platform-app-git-integration-shopee-wo-bca88a-conexa-ia.vercel.app/affiliate/shopee/garimpo) · consulta interna à API oficial disponível na prévia protegida da PR #23. Consulte [o estado da integração](docs/DEVELOPMENT_STATUS.md) antes de habilitar o fluxo comercial.

## Integração em desenvolvimento — integration/shopee-workspaces

Esta branch reúne as PRs [#20](https://github.com/conexaworld-cyber/luminar-platform/pull/20) (`759641d520cee884e53ad948dc2fc71a62fcfae9`) e [#22](https://github.com/conexaworld-cyber/luminar-platform/pull/22) (`b3c84e8314cbbd454ab0b8e6f236a76602cdfb86`). O layout dos hubs usa a disponibilidade por marketplace e perfil. Garimpo e Estúdio continuam em prévia. Nenhum acesso comercial foi liberado.

Quatro migrações receberam os identificadores já presentes no histórico hospedado, preservando os blobs SQL e a ordem. Não reaplicar as versões antigas. Validar em banco local descartável. Em outros ambientes já inicializados, comparar o histórico antes de qualquer sincronização.

Os resultados individuais abaixo pertencem às branches de origem. Para esta integração, verificar [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/quality.yml?query=branch%3Aintegration%2Fshopee-workspaces) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/workflows/database-tests.yml?query=branch%3Aintegration%2Fshopee-workspaces) no SHA da PR. Sem alteração da produção.

## Histórico da PR #22

Plataforma SaaS multimarketplace de inteligência comercial, produtividade e crescimento, com dois hubs independentes sob uma única identidade de usuário.

> **Ponto de entrada para qualquer pessoa ou agente:** leia primeiro [Brief completo do projeto](docs/PROJECT_BRIEF.md), depois [task.md](task.md), [estado atual](docs/DEVELOPMENT_STATUS.md) e [instruções para agentes](AGENTS.md).

## Produto

- **Luminar Seller:** ferramentas para organizar e conduzir a operação de vendedores.
- **Luminar Afiliado:** descoberta de oportunidades e ferramentas para afiliados.
- **Marketplaces no horizonte:** Shopee, Mercado Livre, Amazon, SHEIN e AliExpress Brasil. Cada plataforma tem capacidades e permissões próprias; não presumir equivalência.
- **Primeiro foco de produto:** Shopee Seller e Shopee Afiliado. Outros canais devem permanecer identificados como “Em breve” até terem implementação, autorização e testes próprios.

Uma conta Luminar pode ter assinaturas, permissões, entitlements e carteiras de créditos separados por hub.

## Princípios

- Muita capacidade por trás. Pouca complexidade na frente.
- UX premium, clara, responsiva, rápida e progressiva.
- Não exibir dados, integrações, vendas, comissões, saldos ou resultados fictícios.
- APIs oficiais e autorização verificável; não contornar limites ou políticas de marketplaces.
- Segredos, autorização, créditos e regras financeiras somente no backend.
- Isolamento por workspace, RLS e autorização transacional no banco.
- Baixo custo operacional, com serviços separados somente quando houver justificativa.
- O projeto legado permanece preservado e separado.

## Stack

Next.js, React, TypeScript, Tailwind CSS, CSS Modules, shadcn/ui, Motion, Supabase/PostgreSQL, Supabase Queues/workers, n8n, Cloudflare, Sentry, PostHog, Vitest e Playwright. Rust somente se medições justificarem.

## Estado operacional — 2026-12-19

- A PR **#22** está aberta na branch **feat/premium-home-experience**; não foi mesclada.
- Código funcional validado por CI no commit **dc2ac0768f1d301d00ca3a1113712ab2d07eb256**. Os commits seguintes nesta PR atualizam documentação e não alteram o código funcional.
- Home pública e visões gerais dos hubs Seller/Afiliado foram refinadas.
- A primeira estrutura visual do Estúdio de Conteúdo Afiliado está em /affiliate/studio; não executa geração real nem consome APIs/créditos.
- O Catálogo Seller possui UI e ações server-side para listar, criar, atualizar e consultar detalhes, com validação Zod, sessão autenticada, workspace, entitlement, aceite legal e RPCs de escrita transacionais. A execução real autenticada ponta a ponta contra Supabase local ainda é a próxima etapa.
- O modelo canônico Seller e as migrações estão versionados no branch. As migrações branch-only não devem ser confundidas com migrações aplicadas ao Supabase hospedado.
- **Quality #50567711210 passou:** TypeScript, ESLint, unit tests, build, Chromium, Playwright E2E e upload das evidências.
- **Database Tests #50567711174 passou:** stack Supabase local isolada, reconstrução do banco a partir das migrações versionadas, pgTAP e encerramento da stack.
- Os testes locais não acessam nem alteram o Supabase hospedado.
- A Vercel Preview anteriormente retornou limite de builds do plano (build-rate-limit); não foi feito upgrade. GitHub Quality e Database Tests são gates separados e passaram no head acima.
- Preview automático disponível. Sem merge ou publicação em produção nesta PR. Não alterar configurações remotas, secrets, Auth ou migrations hospedadas sem autorização explícita.

Consulte [task.md](task.md) para o backlog ordenado e [docs/DEVELOPMENT_STATUS.md](docs/DEVELOPMENT_STATUS.md) para histórico e evidências.

## Documentação principal

### Onboarding de agentes e produto
- [Brief completo do projeto — contexto para outra IA](docs/PROJECT_BRIEF.md)
- [Tarefas atuais e próximas etapas](task.md)
- [Instruções obrigatórias para agentes](AGENTS.md)
- [Estado detalhado do desenvolvimento](docs/DEVELOPMENT_STATUS.md)
- [Roadmap](docs/ROADMAP.md)

### Arquitetura e engenharia
- [Arquitetura](docs/ARCHITECTURE.md)
- [Modelo de dados e ERD](docs/DATA_MODEL.md)
- [Identidade, workspaces e acesso](docs/IDENTITY_AND_ACCESS.md)
- [Matriz de grants e RLS](docs/RLS_POLICY_MATRIX.md)
- [Threat model](docs/SECURITY_THREAT_MODEL.md)
- [Testes de banco e pgTAP](docs/DATABASE_TESTING.md)
- [Estratégia de engenharia e entrega estável](docs/ENGINEERING_DELIVERY_STRATEGY.md)
- [Guardrails de implementação Supabase](docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md)

### Design e experiência
- [Contexto de design](DESIGN.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Brief geral de Open Design](docs/OPEN_DESIGN_BRIEF.md)
- [Motion & Visual Craft Playbook](docs/OPEN_DESIGN_MOTION_PLAYBOOK.md)
- [Luminar Core](docs/OPEN_DESIGN_LUMINAR_CORE.md)
- [Catálogo Seller](docs/OPEN_DESIGN_SELLER_CATALOG.md)
- [Estúdio de Conteúdo Afiliado](docs/OPEN_DESIGN_AFFILIATE_STUDIO.md)
- [Garimpo Shopee Afiliado](docs/OPEN_DESIGN_SHOPEE-GARIMPO.md)

### Planos de funcionalidades e decisões
- [Plano ECC — Catálogo Seller](docs/PLANS/FEATURE-SELLER-CATALOG.md)
- [Plano ECC — Garimpo Shopee](docs/PLANS/FEATURE-SHOPEE-AFFILIATE-GARIMPO.md)
- [Plano ECC — aceite legal](docs/PLANS/FEATURE-LEGAL-CONSENT.md)
- [ADR-0009 — modelo canônico do Catálogo Seller](docs/ADR/0009-canonical-seller-catalog.md)
- [ADR-0003 — credenciais de marketplaces](docs/ADR-0003-MARKETPLACE-CREDENTIALS.md)
- [ADR-0004 — workspace pessoal](docs/ADR-0004-PERSONAL-WORKSPACE-PROVISIONING.md)

### Legal e privacidade
- [Pacote de revisão jurídica](docs/legal/LEGAL_REVIEW_BRIEF.md)
- [Minuta dos Termos](docs/legal/TERMS_OF_USE_DRAFT.txt)
- [Minuta da Política de Privacidade](docs/legal/PRIVACY_NOTICE_DRAFT.txt)
- [Governança de retenção e prontidão](docs/RETENTION_RELEASE_READINESS.md)

## Regra de entrega

Toda mudança deve ter escopo, testes e evidências explícitos. Não declarar sucesso sem resultado observado. Não fazer merge, deploy, alteração remota, ativação de Auth, publicação legal ou liberação comercial sem autorização expressa do usuário.
