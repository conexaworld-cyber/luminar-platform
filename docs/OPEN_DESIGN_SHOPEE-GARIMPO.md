# Open Design — Garimpo de produtos (Afiliado / Shopee)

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
