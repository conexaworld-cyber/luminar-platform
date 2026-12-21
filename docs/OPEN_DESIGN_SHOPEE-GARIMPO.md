# Open Design — Garimpo de produtos (Afiliado / Shopee)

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

**20/12/2026:** prévia comprovada com dados reais; moeda exibida em centavos, precisão preservada para análise; filtros, ordenação, comparação e paginação verificados. Atribuição individual segue bloqueada até validação da conta.

**Preparação de conta (20/12/2026):** seção expansível com instruções para localizar Open API/ID no portal oficial, sem coleta de credenciais, foco visível, link seguro e aviso de indisponibilidade. E2E mobile sem overflow; não representa conexão ativa.

**Incremento 20/12/2026 (validado com ofertas reais):** seleção temporária com favoritos e comparação em tabela responsiva, até três ofertas de buscas distintas. Mantém data da consulta, ausência de dados explícita e ações de Estúdio sem créditos. Persistência depende de política de retenção aprovada. Em caso de instabilidade 10000 na primeira consulta interna, avisar quando a busca usar uma oferta por página e manter o mesmo tamanho até a próxima busca.

- Status: first responsive UI implemented with the Luminar visual system; marketplace integration pending.
- Date: 2026-12-16.

## Product job

Ajudar o afiliado a identificar produtos com potencial de divulgação sem precisar interpretar fontes dispersas. O produto deve explicar quais sinais sustentam a análise e quando os dados não são suficientes.

## Entry and navigation

Luminar Afiliado → Shopee → Garimpo de produtos → resultado → detalhe da oportunidade.

A entrada Shopee no hub Afiliado abre o Garimpo. A mesma rota não é apresentada como ferramenta do Seller nem como capacidade equivalente dos outros marketplaces.

## Information hierarchy

1. **Estado da conexão e da fonte:** informar se a integração está configurada, pendente ou indisponível.
2. **Sinais da oportunidade:** vendas no período informado pela fonte, comissão e concorrência entre afiliados.
3. **Resultados:** quando houver fonte autorizada, cada resultado informa período, moeda, origem e atualização dos sinais.
4. **Detalhe:** composição dos sinais, dados ausentes, critérios aplicados e links autorizados.
5. **Ações progressivas:** salvar, criar conteúdo ou copiar link somente quando cada ação tiver integração e permissão confirmadas.

## Implemented states

### Integração indisponível

A página informa que a conexão oficial não está configurada, explica por que o Garimpo ainda não consulta dados e não simula produtos, números, buscas ou conexão.

### Dados parciais

O contrato de domínio identifica quais dimensões estão disponíveis e ausentes. Não cria score ou ranking quando faltam sinais.

### Dados suficientes

A interface futura poderá exibir vendas na janela confirmada pela fonte, comissão com moeda ou taxa claramente identificada e concorrência com definição verificável, além do horário de atualização. "Pronto para análise" não significa "alto potencial".

### Dados desatualizados

Identificar a data de observação e impedir que dados fora da política de frescor sejam apresentados como atuais. A janela máxima de frescor ainda será definida.

### Nenhum resultado

Distinguir ausência real de resultados de falha/indisponibilidade da API.

## Interaction rules

- Uma ação primária por etapa.
- Filtros avançados ficam recolhidos até serem necessários.
- Não exigir que o usuário conheça nomes técnicos de endpoints ou campos.
- Estados são comunicados por texto e ícone, nunca só por cor.
- Respeitar teclado, foco visível, zoom e redução de movimento.
- Não criar controles que aparentem funcionar sem ação real.

## Visual direction

Aplicar a identidade visual própria da Luminar: fundo quase branco, superfícies brancas, bordas cinza discretas, tipografia de alto contraste e violeta como acento. A cor laranja da Shopee aparece apenas como identificador contextual. O objetivo é transmitir clareza, precisão e confiança, mantendo densidade baixa e navegação direta.

## Responsive behavior

- Desktop: hierarquia ampla, com contexto e estado da integração antes dos sinais.
- Tablet: cartões em uma grade adaptável.
- Mobile: sinais empilhados, conteúdo em uma coluna e navegação compacta.
- Nenhum breakpoint pode provocar rolagem horizontal.

## Validation checklist

- [x] O usuário entende que a integração ainda não está configurada.
- [x] O usuário conhece os três sinais que formarão a análise.
- [x] A interface não exibe valores ou produtos fictícios.
- [x] O estado de indisponibilidade é compreensível e acessível.
- [x] Layout adaptado para desktop e mobile.
- [ ] Confirmar os campos reais da API autorizada da Shopee.
- [ ] Definir janela de vendas, frescor, pesos e critério de ranking.
- [ ] Integrar busca, filtros e resultados com dados reais.


## Atualização — 2026-12-17

A busca visual e a Server Action estão implementadas, mas a consulta externa permanece bloqueada por um release gate fechado por padrão. Credenciais cadastradas não liberam a funcionalidade. Antes da primeira consulta real, a Luminar precisa verificar entitlement do hub Afiliado, plano, créditos disponíveis, reserva atômica e limite de uso. O estado bloqueado deve ser comunicado sem simular produtos ou métricas.
