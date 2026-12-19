# Open Design — Brief da Luminar

## Objetivo

Projetar uma plataforma multimarketplace poderosa, fácil de compreender e operar, com identidade visual própria e padrão de acabamento premium. A experiência deve ser simples no uso sem parecer genérica na apresentação.

## Princípio central

**Muita capacidade por trás. Pouca complexidade na frente.**

Simplicidade de operação não significa pobreza visual. Clareza, personalidade, direção de arte e acabamento de alto nível devem coexistir.

## Direção visual

- Criar uma direção de arte própria para cada superfície, coerente com a identidade Luminar e com a tarefa do usuário.
- Não tratar branco, cinza, violeta, cartões e layouts centralizados como uma receita obrigatória para todas as páginas. Usar os tokens da marca com intenção; variar composição, contraste, escala, ritmo, fundos e materiais quando a página pedir.
- Buscar uma apresentação premium, com hierarquia tipográfica marcante, composição deliberada, uso intencional de imagens / ilustrações / visualizações, bom recorte, profundidade e espaço negativo.
- Evitar o resultado automático de template SaaS: título centralizado, três cartões iguais e uma sequência repetitiva de grids, a menos que essa estrutura seja realmente a melhor solução.
- Usar layouts editoriais, assimétricos, split-screen, full-bleed, sobreposições, imagens em camadas, seções contrastantes ou tipografia expressiva quando fizer sentido para o conteúdo e para a marca.
- Luminar é a identidade principal; o acento de marca registrado no design system orienta a interface. Cores de marketplace aparecem apenas como acentos contextuais, sem sugerir endosso oficial.
- Cartões e painéis devem priorizar conteúdo e ação. Não adicionar widgets, métricas, brilhos, gradientes, vidro ou decoração sem função visual clara.
- Componentes acessíveis, responsivos e consistentes; CSS Modules e Tailwind podem ser usados de forma complementar, preservando componentes leves e previsíveis.
- Toda referência visual deve ser interpretada pelo aspecto que o usuário pediu. Se ele pedir apenas movimento, layout, profundidade ou transições, não copiar tema, paleta, conteúdo, tipografia, marca ou ativos da referência.

## Movimento e interação

O Open Design deve considerar movimento como uma capacidade de design disponível, e não ficar restrito a fades genéricos e pequenos hovers. Para técnicas, critérios de seleção e implementação, seguir obrigatoriamente o documento docs/OPEN_DESIGN_MOTION_PLAYBOOK.md.

Capacidades disponíveis quando justificadas pela tarefa:

- Narrativas com seções sticky/pinned e progresso controlado pela rolagem.
- Animações scrubbed, nas quais a rolagem controla o andamento e o sentido inverso desfaz a sequência.
- Vídeo ou sequência de frames sincronizada com a rolagem, com poster e fallback estático.
- Profundidade com camadas e parallax moderado.
- Revelações tipográficas com máscaras, recortes, movimento e foco progressivo.
- Transições entre cenas e seções com sobreposição / máscaras.
- SVGs que se desenham, hotspots e revelação progressiva de informação.
- Imagens com zoom, cards com perspectiva/tilt em dispositivos com hover e microinterações bem acabadas.
- Indicadores de progresso e contadores apenas quando os valores forem reais e confirmados.

Escolher poucas interações de destaque. Não adicionar movimento só para demonstrar efeito.

## Política por superfície

- **Marketing, landing pages e páginas editoriais:** podem usar direção de arte mais expressiva, imagem de impacto, composição cinematográfica, narrativa por rolagem, cenas fixas, mídia sincronizada e transições marcantes. O primeiro viewport precisa funcionar imediatamente e não pode depender de rolagem para mostrar a mensagem principal.
- **Seller e Afiliado autenticados:** devem parecer produtos premium, mas priorizar velocidade, leitura e operação. Microinterações, feedback, transições curtas e visualizações de dados podem ser refinados; narrativas longas, parallax atrás de dados e revelações que atrasam tarefas não devem ser usados em tabelas, formulários, catálogo, navegação ou rotinas frequentes.

## Navegação

1. Hub: Seller ou Afiliado.
2. Marketplace.
3. Área de trabalho.
4. Ferramenta.
5. Detalhes, filtros e configurações.

Evitar menus extensos e excesso de opções simultâneas. Mostrar primeiro o essencial; revelar recursos avançados progressivamente.

## Regras de produto

- Estados vazios devem explicar a situação e orientar o próximo passo real.
- Nunca representar integração, venda, comissão, saldo, ranking ou métrica que não tenha sido confirmada.
- Toda ação visualmente interativa precisa ter comportamento real e equivalente por teclado/toque.
- A interface deve ser desenhada a partir da tarefa e da dor do usuário, não de uma coleção de widgets.
- Respeitar prefers-reduced-motion, navegação por teclado, foco visível, zoom e touch.
- Conteúdo deve continuar completo e legível se JavaScript, vídeo ou animação não carregar.
- Não bloquear, reescrever ou sequestrar a rolagem natural.

## Primeira aplicação: Garimpo Shopee

A jornada inicial do Garimpo usa uma entrada contextual no hub Afiliado. A tela explica os três sinais centrais — vendas, comissão e concorrência — e deixa explícita a indisponibilidade da integração até que a conexão autorizada e o mapeamento dos campos estejam prontos. O refinamento visual não pode simular dados nem esconder esses estados reais.

## Validação

Avaliar clareza, encontrabilidade, acessibilidade, responsividade, densidade visual, consistência da marca, qualidade de composição, uso intencional de imagens, hierarquia tipográfica e qualidade de movimento. Revisar desktop, tablet e mobile, incluindo preferência por movimento reduzido, teclado e fallback sem mídia.
