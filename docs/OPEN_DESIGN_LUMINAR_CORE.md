# Open Design — Luminar Core

## Objetivo

Estabelecer a estrutura compartilhada da aplicação para os hubs Luminar Seller e Luminar Afiliado, com navegação contextual, identidade visual consistente e comportamento responsivo.

## Princípio

**Muita capacidade por trás. Pouca complexidade na frente.**

O Core deve funcionar como uma moldura de aplicação compartilhada. Ele não deve antecipar a implementação dos módulos comerciais nem apresentar dados inexistentes.

## Estrutura

- Sidebar persistente em desktop.
- Navegação móvel em disclosure acessível.
- Alternância explícita entre Seller e Afiliado.
- Cabeçalho contextual com identificação do hub.
- Acesso à entrada da conta e à Central de Privacidade.
- Navegação por seções reais da página; links não devem apontar para destinos inexistentes.
- Área principal com largura fluida e limite de leitura.

## Estados de produto

- As páginas dos hubs são prévias de interface enquanto Auth permanece desabilitado.
- Conectores ainda não configurados devem aparecer como não conectados.
- Não exibir vendas, pedidos, comissões, saldos, contagens ou rankings fictícios.
- Cada módulo em construção deve explicar sua finalidade e o que falta para ser habilitado.
- O Garimpo Shopee permanece uma prévia independente; não representa uma integração ativa.

## Padrões visuais

- Fundo branco e superfícies neutras.
- Violeta Luminar como acento de navegação e ação.
- Bordas discretas, tipografia de sistema e espaçamento em múltiplos de 4px.
- Estados de foco visíveis e áreas de toque confortáveis.
- Sem excesso de cartões, gráficos decorativos ou animações sem função.

## Critérios de aceite

1. Seller e Afiliado usam o mesmo shell.
2. A alternância entre hubs funciona por links reais.
3. A navegação aponta para seções existentes ou rotas implementadas.
4. A prévia não sugere que Auth, integração ou dados estejam ativos.
5. O layout permanece utilizável em viewport móvel, sem rolagem horizontal.
6. TypeScript, ESLint, testes unitários, build e E2E passam na CI.
