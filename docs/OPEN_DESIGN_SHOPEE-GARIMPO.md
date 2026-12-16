# Open Design — Garimpo de produtos (Afiliado / Shopee)

- Status: information architecture and interaction contract defined; visual build pending the approved Vallmax reference.
- Date: 2026-12-16.

## Product job

Ajudar o afiliado a identificar oportunidades de divulgação na Shopee sem precisar interpretar fontes dispersas. O produto deve explicar por que um item aparece como oportunidade, quais sinais sustentam a análise e quando os dados não são suficientes.

## Entry and navigation

Luminar Afiliado → Shopee → Garimpo de produtos → resultado → detalhe da oportunidade.

O Garimpo pertence ao hub Afiliado. Não deve aparecer como funcionalidade equivalente do Seller nem sugerir que os outros marketplaces já oferecem a mesma capacidade.

## Information hierarchy

1. **Estado da conexão e da fonte:** informar se a conta/API está conectada, pendente ou indisponível.
2. **Filtros essenciais:** busca textual e critérios para vendas, comissão e concorrência, somente quando houver campos reais e validados.
3. **Resultados:** produtos ordenados por uma regra explicável e aprovada; cada resultado informa o período de vendas, a moeda da comissão, a origem e a atualização dos sinais.
4. **Detalhe:** composição dos sinais, dados ausentes, critérios aplicados e links autorizados.
5. **Ações progressivas:** salvar, criar conteúdo ou copiar link somente quando cada ação tiver integração e permissão confirmadas.

## Required states

### Integração indisponível
Explicar que o Garimpo ainda não pode consultar a fonte autorizada. Não exibir números, produtos de exemplo nem botão que simule uma conexão real.

### Dados parciais
Mostrar quais dimensões estão disponíveis e quais não foram fornecidas pela fonte. Não criar score ou ordenar como se todos os sinais fossem conhecidos.

### Dados suficientes
Exibir vendas na janela exata devolvida/confirmada pela fonte, comissão com moeda ou taxa claramente identificada e concorrência com definição verificável, além do horário de atualização. "Pronto para análise" não significa "alto potencial".

### Dados desatualizados
Identificar a data de observação e impedir que dados fora da política de frescor sejam apresentados como atuais. A janela máxima de frescor ainda será definida.

### Nenhum resultado
Distinguir ausência real de resultados de falha/indisponibilidade da API. Orientar a revisar os filtros somente quando a pesquisa estiver operacional.

## Interaction rules

- Uma ação primária por etapa.
- Filtros avançados ficam recolhidos até serem necessários.
- Não exigir que o usuário conheça nomes técnicos de endpoints ou campos.
- Estados são comunicados por texto e ícone, nunca só por cor.
- Respeitar teclado, foco visível, zoom e redução de movimento.
- Não criar controles que aparentem funcionar sem ação real.

## Visual reference

A direção visual existente da Luminar é clean, clara e discreta. A referência Vallmax previamente aprovada deve ser preservada sem redesign: este documento define estrutura de informação e estados, não autoriza criar uma nova identidade ou substituir a referência. O repositório novo não contém os arquivos completos da referência Vallmax; por isso, a implementação visual fica separada até que a referência possa ser aplicada com fidelidade.

## Responsive behavior

- Desktop: filtros essenciais em linha curta ou painel compacto; resultados com informação primária e atualização visíveis.
- Tablet: reduzir colunas e manter filtros essenciais acessíveis.
- Mobile: filtros em painel progressivo, resultados em cartões verticais e ações com alvos de toque adequados.
- Nenhum breakpoint pode provocar rolagem horizontal.

## Validation checklist

- O usuário entende se a Shopee está conectada?
- Consegue diferenciar dado indisponível de zero?
- Entende o período reportado para vendas?
- Entende se comissão é percentual ou valor por venda e em qual moeda?
- Consegue ver quando a concorrência não foi informada?
- O sistema evita score e ranking quando faltam sinais essenciais?
- O layout continua fiel à referência aprovada e legível em mobile?
