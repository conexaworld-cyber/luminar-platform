# Open Design — Luminar Core

## Objetivo

Estabelecer a estrutura compartilhada da aplicação para os hubs Luminar Seller e Luminar Afiliado, com navegação contextual, identidade visual consistente, acabamento premium e comportamento responsivo.

## Princípio

**Muita capacidade por trás. Pouca complexidade na frente.**

O Core deve funcionar como uma moldura de aplicação compartilhada. Ele não deve antecipar a implementação dos módulos comerciais nem apresentar dados inexistentes. O shell deve dar suporte ao conteúdo de cada hub, não impor um template visual idêntico a todas as páginas.

## Estrutura

- Sidebar persistente em desktop.
- Navegação móvel em disclosure acessível.
- Alternância explícita entre Seller e Afiliado.
- Cabeçalho contextual com identificação do hub.
- Acesso à entrada da conta e à Central de Privacidade.
- Navegação por seções reais da página; links não devem apontar para destinos inexistentes.
- Área principal com largura fluida e limite de leitura quando adequado ao conteúdo.
- A composição interna de cada rota pode variar conforme a tarefa, sem quebrar consistência de navegação, tokens e acessibilidade.

## Estados de produto

- As páginas dos hubs são prévias de interface enquanto Auth permanece desabilitado.
- Conectores ainda não configurados devem aparecer como não conectados.
- Não exibir vendas, pedidos, comissões, saldos, contagens ou rankings fictícios.
- Cada módulo em construção deve explicar sua finalidade e o que falta para ser habilitado.
- O Garimpo Shopee permanece uma prévia independente; não representa uma integração ativa.

## Padrões visuais

- Aplicar o design system da Luminar sem transformar superfícies brancas, cartões iguais e layout centralizado em padrão obrigatório de toda tela.
- Seller e Afiliado devem parecer produtos premium: tipografia bem hierarquizada, alinhamento rigoroso, boa densidade, contraste, espaçamento e estados consistentes.
- O shell pode ser visualmente contido para deixar os módulos respirarem; o conteúdo principal deve ter composição própria e evitar repetição de cards genéricos.
- Manter os tokens de marca e os acentos contextuais documentados no design system.
- Estados de foco visíveis e áreas de toque confortáveis.

## Movimento no Core e nos hubs

- A navegação e os controles podem usar microinterações breves, consistentes e funcionais.
- Transições entre estados ou painéis devem reforçar continuidade espacial sem atrasar o usuário.
- Não aplicar histórias longas com seções pinned, vídeos scrubbed ou parallax decorativo ao shell, tabelas, formulários, catálogos, filtros ou rotinas frequentes.
- Gráficos podem desenhar progressivamente apenas quando representam dados reais confirmados.
- Respeitar preferência por movimento reduzido e oferecer estado estático equivalente.
- Para decisões e técnicas de implementação, seguir docs/OPEN_DESIGN_MOTION_PLAYBOOK.md.

## Critérios de aceite

1. Seller e Afiliado usam o mesmo shell.
2. A alternância entre hubs funciona por links reais.
3. A navegação aponta para seções existentes ou rotas implementadas.
4. A prévia não sugere que Auth, integração ou dados estejam ativos.
5. O layout permanece utilizável em viewport móvel, sem rolagem horizontal.
6. A qualidade visual não depende de um padrão repetido de cards ou do shell.
7. Movimento não atrasa tarefas e respeita a preferência por movimento reduzido.
8. TypeScript, ESLint, testes unitários, build e E2E passam na CI.
