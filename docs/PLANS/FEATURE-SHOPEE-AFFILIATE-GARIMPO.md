# ECC Plan — Garimpo de produtos para Afiliados (Shopee)

### 2026-12-21 — Sprint de fechamento do Garimpo (PR #23)

- Base `6a5e0dc0523be55be971086f76648f21bc8769d4` validada com [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50935035413) (490 unitários, 1 integrado no gate de banco, 46 E2E), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50935035334) (534 pgTAP, 11/11 Storage), [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50935035266) e [evidências](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7931724506).
- Preview autenticado dessa base: 50 destaques oficiais; teclado página 1: 22 saídas de cache sem acessórios de limpeza; página 2: 19, sem interseção com a primeira, ainda 2 acessórios com prefixos variados. Ventilador: 39 ofertas de cache, sem casos de limpeza/soprador observados; busca explícita escova ventilador: 45 ofertas oficiais distintas. Uma geração individual de link retornou link e ação Copiar link pela interface, sem publicação; não inspecionar nem registrar a URL atribuída. Atribuição de venda não confirmada.
- Correção estrutural: comparar posição da primeira menção ao produto com substantivos de limpeza, independentemente de prefixos de propaganda, marca ou kit; manter produto antes do acessório e consultas explícitas. 10 regressões adicionais, 6 falham na base e 55/55 passam no runner Node adaptado. Cache oficial refiltrado na leitura, sem invalidar contingência. Novo CI e confirmação real do Preview pendentes.
- Critério de saída do **piloto privado**: CI verde, busca real/destaques, paginação sem duplicação, fallback com indicação de origem e horário, amostra dos termos problemáticos sem os desvios conhecidos, pesquisa explícita de acessórios e link individual funcional. Não perseguir precisão de 100% para todo o catálogo por exceções de nomenclatura. Indisponibilidade externa (10000), quantidade/variação de resultados, janela de vendas, contagem de afiliados, autorização de catálogo parceiro em escala, atribuição comercial e gate generalizável de conta são riscos/pendências externas ou de lançamento, não transformar em dados inventados ou liberar comércio. Após esses critérios do piloto, congelar escopo, avançar para próximo módulo e reabrir Garimpo somente com defeito concreto ou dados oficiais novos. Piloto permanece limitado ao titular e à validade autorizada. Sem merge, deploy de produção, migration hospedada, créditos ou alteração de credencial.

### 2026-12-21 — Sprint de Retomada 03: precisão da busca (PR #23)

- Base `cc3504f0ecae4d6f2950862426fb5c8fc46578a1` aprovada: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50932927182), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50932927281) e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50932927179). [Teste autenticado do Preview](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7931568850): 50 destaques, teclado 23 + 21 sem duplicatas (cache de contingência), ventilador 44, caixa de som 50 (API).
- Filtro conservador de títulos liderados por acessórios de limpeza, incluindo mini sopradores, escovas, espanadores, kits e ventilador soprador; consultas explícitas por acessórios e kits liderados pelo produto preservados. A mesma função já filtra ofertas novas, parceiros e cache na leitura; não invalidar cache de contingência nem alterar quotas, ordenação ou paginação. Heurística textual, não classificação completa de produtos.
- 19 casos de regressão adicionados (45 casos de relevância, todos aprovados no runner Node local adaptado; Vitest e demais gates pendentes no novo SHA). Validação real pós-correção pendente. Sem dependências, alteração de credenciais, migração, merge ou deploy de produção.

### 2026-12-21 — Sprint de Retomada 02: contrato de paginação e fallback (PR #23)

- Base `243f9b3acf296e6032f3f545e7375dacfd92b00b` validada: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50931450245), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50931450424) (534 pgTAP, 11/11 Storage privado, concorrência e Auth) e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50931450665) aprovados. [Evidência da Sprint 01](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7931216054).
- O Garimpo rejeita cache local/persistente cujo número, tamanho ou ordenação divergem do contrato; somente primeira página nova admite as combinações negociadas previstas. Cache válido mantém ordem e tamanho nas páginas seguintes. Fallback complementar terminal respeita o último limite oficial tentado, inclusive 10, sem inventar paginação ou consumir créditos. Negativas e quotas permanecem inalteradas. Testes de regressão cobrem divergência de página/tamanho/ordem, reuso negociado e limite da consulta complementar.
- Novo CI e validação real no Preview pendentes. Sem dependências, migrations, alteração de credencial, merge ou deploy de produção.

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

### 2026-12-21 — Shopee: validação do titular e links individuais

- Portal oficial: acesso à Open API confirmado na conta titular e geração manual de um short link real concluída.
- Diagnóstico temporário no preview (`ac9eb1266341e9c57018f0256f8ae138df784b35`): POST retornou `forbidden` antes da confirmação de correspondência do App ID e da chamada à Shopee. Não houve comprovação de sucesso via API Vercel; sem novas tentativas automáticas. Rota removida neste checkpoint; o preview imutável anterior tinha expiração curta e acesso restrito.
- `generateShortLink` aceita URL e `subIds` para rastreamento, não troca o beneficiário de comissões. Próximo passo: validação segura da credencial existente e vínculo verificado ao workspace pessoal do titular; outros afiliados devem usar conexão própria autorizada. Sem fallback global, cobrança de créditos, alteração de segredos, aplicação de migração hospedada ou merge de produção.
- Checkpoint anterior de armazenamento: Quality e OpenDesign passaram; suíte SQL 520/520 passou, mas o teste integrado de isolamento falhou na atualização administrativa de usuário Auth de teste (run 50729172606), ainda pendente de correção/validação.

- Status: domain contract and first responsive interface implemented; provider mapping and live integration pending.
- Date: 2026-12-16.
- Scope: first product-design and domain slice for the Affiliate hub.
- Delivery mode: UI and domain foundation; no production integration.

## Preparação segura da conexão individual (proposta local)

Onboarding de conta Shopee Afiliado · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `e2302a0a1471b2c6910fdc8b11668de2405a10e5`. Proposta SQL fora das migrations, composta apenas em transação pgTAP revertida: RPC trusted-only revalida sessão existente, usuário confirmado, titular do workspace pessoal, membership owner, entitlement e aceites; verifica formato/validade temporal da prova fornecida pelo backend, vincula uma conta e App ID exclusivos com chaves únicas, separa namespace Seller/Afiliado e grava conexão, Vault e capability exata atomicamente. Nenhum caminho de cadastro real, credencial real, quota ativa ou consumo de créditos; rotação, revogação/transferência e retenção pendentes. Teste de quota independente com política sintética (2/minuto, não comercial). [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50691588186) aprovado (291 unitários, 44 E2E, lint/type/build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50691588107) aprovado: 16 arquivos / 409 assertions (32 novas), duas contas sintéticas, bloqueios de sessão alheia, usuário não confirmado, falta de aceite, vínculo duplicado, isolamento Vault e preservação Seller; regressão Auth/CRUD/favoritos local. Corrigidos os erros da expressão regular PostgreSQL e da primeira edição do SQL nas rodadas anteriores; SHA final verde. [Preview READY](https://luminar-platform-r5p4mi0ff-conexa-ia.vercel.app/affiliate/shopee/garimpo) inclui seção de preparação com portal oficial e aviso de bloqueio, conferida no navegador no SHA de UI anterior `f4c328d` e em E2E mobile. Não houve migração hospedada, merge ou geração de link real. Próximo: obter documentação oficial da área Abrir API do portal de afiliados, confirmar se há operação de identidade/escopo (sucesso de busca não é prova); se não houver, projetar método oficial alternativo sem assumir titularidade. Nunca solicitar App ID/secret por chat. Revisar e implementar verificador real, quota aprovada, ciclo de revogação/rotação, fluxo Auth protegido e teste com conta autorizada antes de aprovar implantação.

## Links de afiliado — estrutura protegida, liberação pendente

Links individuais Shopee · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `f649d0e992669c5eeeca7fe06dc2f7dffd5bd252`. Busca normal e interna descartam a atribuição da credencial global e expõem apenas URL canônica construída de IDs numéricos. Ação de geração exige sessão confirmada, aceite legal, plano, workspace pessoal do titular, conexão Shopee ativa e única com capability `affiliate.shopee.link.generate`, quota independente e credencial Vault vinculada ao usuário, conta externa e instante de validação; revalida autorização antes da mutação, valida domínio do resultado e não repete a mutação. Sem uso de carteira/créditos. A UI prevê gerar, abrir e copiar apenas quando gate local ativo; no hosted, exibe aviso e mantém a ação fechada. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50690022061) passou (291 unitários / 37 arquivos, 43 E2E Chromium, TypeScript, ESLint e build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50690022004) passou (pgTAP e regressão Auth/CRUD/favoritos local). [Preview READY](https://luminar-platform-63g1m26oh-conexa-ia.vercel.app/affiliate/shopee/garimpo) conferido no navegador: aviso visível, modo prévia interna, geração indisponível. Não houve geração real, mudança de schema hospedado, liberação comercial ou merge. Próximo: onboarding seguro de conta Afiliado com verificação oficial de titularidade/escopo, quota específica, testes de isolamento com duas contas e credenciais sintéticas e validação do contrato GraphQL/URL com provedor antes de qualquer abertura hospedada; retenção de favoritos continua pendente.

## Favoritos autenticados — integração local validada, não liberada

Favoritos autenticados do Garimpo · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `3c6f5d2d73a29dce6312da438fc7b1c586679038`. Server Actions list/set usam sessão SSR, filtro próprio por usuário/workspace, validação estrita de IDs, estado desejado idempotente e revalidação no RPC; recusam workspace que mudou. Painel lista referências por ID (sem inventar detalhes), permite remover e recarregar; ação de salvar conectada à oferta quando a busca e o modo local estiverem ativos. Gate exige GitHub Actions, flag do teste descartável, URLs loopback exatas, Auth habilitado e ausência de Vercel. Não há caminho de ativação hospedada por flag. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688910309) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688910307) aprovados: 15 arquivos pgTAP / 377 assertions, duas contas + duas sessões da mesma conta, corrida de duplicação e 23 requisições concorrentes (19 adicionais aceitas, 4 negadas após limite de 20), isolamento no mesmo workspace e entre workspaces, remoção e reuso de slot; nenhum saldo/reserva/ledger. Chromium local autenticado comprovou referência persistida após reload, remoção e reload vazio, além de cadastro, recuperação e CRUD Seller sem regressão. Busca real e botão de salvar da oferta não executados no modo local (API comercial continua bloqueada). [Preview READY](https://luminar-platform-iaec3d69t-conexa-ia.vercel.app/affiliate/shopee/garimpo) mantém seleção temporária; nenhuma alteração no banco hospedado, produção ou créditos. Próximo passo: planejar/validar geração de links com associação de credencial à conta afiliada, sem usar credencial compartilhada para atribuição; persistência real depende de revisão de retenção/termos, hidratação de ofertas e migração autorizada.

Favoritos autenticados do Garimpo · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23), código `2bf0aa268bcafa2ebb1435c36776e15761d39cf6`. Fundação SQL em `supabase/proposals/affiliate_favorites.sql`, fora das migrations e sem integração com UI: tabela mínima de IDs Shopee por usuário/workspace (sem snapshots, links ou créditos); RLS, SELECT próprio, RPC invoker com autorização interna, limites de 20 por slots únicos, operações idempotentes e locks de conta/membership/entitlement/documentos. A CI compõe a proposta e testes numa transação pgTAP revertida: 38 novas assertions, 377 no total. [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688074823) e [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50688074840) aprovados, inclusive regressão Seller/Auth local. [Preview READY](https://luminar-platform-2mnu96p1c-conexa-ia.vercel.app/affiliate/shopee/garimpo) sem alteração funcional do frontend: favoritos seguem temporários. A concorrência é protegida por constraint e locks, mas teste com sessões simultâneas e CRUD autenticado via PostgREST ainda pendentes. Nenhum SQL foi executado no Supabase hospedado; não ativar a proposta como migração antes de revisão de retenção/termos Shopee, ciclo de remoção de membership e autorização expressa. Próxima etapa: contrato de listagem/atualização de dados reais e teste concorrente local, seguidos da integração da UI autenticada atrás dos gates.

A seleção atual é temporária. Não habilitar armazenamento persistente antes da revisão do escopo de `marketplace_operational`, das condições de armazenamento/atualização da API Shopee e da política de retenção aplicável.

- Escopo proposto: favorito individual no workspace selecionado; chave marketplace + shop ID + item ID, vinculada ao usuário autenticado e workspace. Não armazenar payload bruto, links atribuídos, credenciais, termos de busca nem snapshots de preços/comissões sem necessidade aprovada.
- Ao listar, revalidar sessão confirmada, aceite legal vigente, membership ativa e entitlement Affiliate. O usuário poderá remover seus favoritos; sem acesso entre usuários/workspaces, mesmo com IDs conhecidos. Limite inicial de 20 por usuário/workspace e deduplicação por chave composta.
- Implementação futura: migração e testes em Supabase local isolado; função transacional com autorização revalidada, RLS, grants mínimos e testes de concorrência/limite, isolamento entre contas, remoção e direitos de privacidade. Não usar service role para CRUD comum. O indicador de retenção deve incluir a nova tabela no inventário quando ela existir; o prazo/disposição e evidência de revisão permanecem pendentes, sem inferência jurídica.
- Dados de oferta consultados novamente pela API somente quando permitido; mostrar indisponibilidade e horário real, sem inventar preço ou comissão. Não gerar link oficial com credencial de outro afiliado. Vincular somente a conta de afiliado autorizada, conforme contrato e escopos confirmados.
- Nenhuma ação de favoritos, comparação, consulta ou link consome créditos. Abertura comercial e migrações hospedadas ainda dependem das aprovações existentes.

## 1. Problem and outcome

Afiliados precisam encontrar produtos com potencial de divulgação, priorizando:

1. volume de vendas no período informado pela fonte;
2. qualidade da comissão;
3. concorrência entre afiliados que divulgam o produto.

O Garimpo deve tornar essas dimensões comparáveis e explicáveis. Não deve transformar ausência de informação em uma pontuação baixa nem apresentar estimativas como dados oficiais.

## 2. Discovery findings

- A Shopee é o primeiro marketplace previsto para conteúdo e ferramentas do hub Afiliado.
- A integração oficial da Shopee ainda não está configurada na nova Luminar.
- A documentação disponível não comprova quais campos de vendas, comissão ou quantidade de afiliados estarão disponíveis no acesso autorizado.
- Os sinais são requisitos internos da Luminar, não uma declaração de que a API fornece cada campo.
- Não usar scraping, fontes não autorizadas ou inferência silenciosa para preencher lacunas.

## 3. Scope

### Incluído
- Contrato interno de evidências numéricas com origem e horário de observação.
- Período de medição explícito para vendas e moeda explícita para comissão fixa.
- Verificação de prontidão dos três grupos de sinais do Garimpo.
- UX responsiva do estado de integração indisponível.
- Testes unitários e E2E para os estados implementados.

### Fora deste incremento
- OAuth, conexão de conta ou chamadas à Shopee Open API.
- Coleta de produtos, vendas, comissão ou volume de afiliados.
- Algoritmo de score, pesos, ranking ou recomendação automática.
- Dados demonstrativos em interfaces ou métricas fictícias.
- Geração de imagens/vídeos, billing, créditos ou publicação de conteúdo.

## 4. Regras de domínio

- Sinais obrigatórios: vendas no período explicitamente informado, comissão e concorrência de afiliados.
- O período de vendas não é fixado como mês-calendário nem últimos 30 dias até que a fonte e o produto confirmem a semântica.
- Comissão é evidência suficiente quando existe taxa percentual ou valor por venda com código de moeda explícito.
- Cada valor válido precisa de horário de observação e origem verificável.
- Valores ausentes, inválidos ou sem proveniência são tratados como indisponíveis.
- Prontidão dos sinais não equivale a potencial alto e não produz score.
- A semântica de "concorrência de afiliados" depende do campo que a fonte autorizada realmente disponibilizar.
- Ranking só poderá ser definido após validar campos reais e aprovar pesos, janela temporal e critérios de desempate.

## 5. Critérios de aceite

- [x] Contrato tipado não confunde valor ausente com zero.
- [x] Contrato valida origem, observação, período de vendas, moeda e domínio dos números.
- [x] Prontidão informa dimensões ausentes.
- [x] Testes unitários cobrem dados completos, parciais e inválidos.
- [x] Tela de estado indisponível criada com identidade visual Luminar.
- [x] Hub Afiliado oferece entrada contextual para o Garimpo Shopee.
- [x] Testes E2E cobrem navegação, conteúdo e viewport mobile.
- [ ] Confirmar com a documentação/acesso aprovado da Shopee o mapeamento campo a campo.
- [ ] Aprovar janela de vendas, frescor, pesos e regra de ranking.
- [ ] Implementar integração somente após aprovação de acesso e testes de contrato.

## 6. Plano ECC e qualidade

1. Descoberta: registrar o problema, sinais desejados e lacunas da API.
2. Planejamento: separar contrato de domínio, mapeamento do provedor, UX e integração.
3. Open Design: definir hierarquia, estados e direção visual própria da Luminar.
4. Implementação: contrato puro em TypeScript e interface sem infraestrutura externa.
5. Validação: TypeScript, ESLint, Vitest e Playwright.
6. Entrega: manter integração bloqueada até acesso e mapeamento confirmados.

Nenhum agente ECC externo foi invocado nesta etapa; o plano e os critérios ficam registrados para revisão rastreável.


## Atualização de implementação — 2026-12-17

A interface de busca, o cliente GraphQL server-only e a Server Action foram implementados. A busca real permanece bloqueada por um release gate fechado por padrão. O gate impede chamadas ao Supabase e à Shopee até que sejam implementados e testados: entitlement por workspace/hub, regras de plano e créditos, reserva/consumo atômico, rate limit e confirmação do schema no Open API Explorer autenticado.

As credenciais configuradas na Vercel não equivalem a entitlement nem autorizam ativar a busca. O modelo atual do banco não possui assinatura/entitlement por hub ou carteira de créditos. O campo starting_hub é apenas preferência de navegação. Não habilitar o release gate para testar credenciais.

Critérios ainda pendentes: entitlement do Afiliado; planos, créditos e custo por uso; reserva idempotente e transacional; limites de chamadas; validação dos campos da API; teste real controlado. Não há evidência autorizada de quantidade de afiliados concorrentes por produto; esse indicador não deve ser inventado.


## Atualização de reserva de créditos — 2026-12-17

A Server Action agora resolve a autorização do workspace, solicita reserva de créditos pela RPC `reserve_hub_action_credits` (preço obtido no banco, nunca enviado pelo navegador), chama o provedor e captura a reserva após sucesso. Em falha do provedor, solicita liberação; se a captura falhar depois de uma resposta bem-sucedida, mantém a reserva pendente para conciliação, em vez de liberar consumo já realizado. O gate de release continua fechado por padrão. Ainda faltam rate limiting, política comercial e mapeamento oficial autenticado dos campos da API; portanto, não habilitar a busca.
