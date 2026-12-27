# Luminar — Design System

**Identidade oficial 24/12/2026:** Figtree, grafite #121417, prata #D9DCE1, laranja #FF5A1F; os quatro HTML em `docs/design-source/` prevalecem sobre tokens provisórios deste documento. Não inventar novas interfaces. Ver `docs/OFFICIAL_FRONTEND_MIGRATION.md`.

> Category: Commercial Intelligence & SaaS
> Uma plataforma multimarketplace de inteligência comercial que transforma operações complexas em decisões simples.

## 1. Visual Theme & Atmosphere

A Luminar deve transmitir clareza, confiança, inteligência e precisão, com personalidade visual reconhecível e acabamento premium. O sistema não deve ser confundido com um template SaaS genérico.

A marca mantém os próprios tokens e decisões visuais; a composição pode variar conforme a superfície. Páginas públicas podem ser editoriais, expressivas, assimétricas, image-led ou usar sequências visuais imersivas quando isso fortalece a mensagem. Áreas operacionais devem ser mais contidas, mas continuam exigindo excelente hierarquia, tipografia, espaçamento, contraste, estados e acabamento.

O princípio orientador é: **muita capacidade por trás, pouca complexidade na frente**. Simplicidade funcional não significa aparência visual simplificada ou sem personalidade.

Para direção de arte, animação, scroll storytelling e padrões de execução, o documento normativo é docs/OPEN_DESIGN_MOTION_PLAYBOOK.md.

## 2. Color Palette & Roles

### Identidade Luminar
- Canvas: #FFFFFF — fundo principal quando uma superfície clara for adequada.
- Surface: #FAFAFA — superfícies secundárias.
- Surface Elevated: #FFFFFF — cartões e menus.
- Text Primary: #171717 — títulos e conteúdo principal.
- Text Secondary: #666666 — descrições e metadados.
- Border: #E5E5E5 — divisórias e contornos.
- Brand Accent: #6558D3 — acento provisório da identidade Luminar; deve ser validado antes do lançamento da marca.

Esses são tokens de marca, não uma imposição de que todas as páginas sejam brancas. Variações tonais, seções escuras, contrastes fortes e fundos visuais podem ser usados em uma direção de arte específica, sem inventar uma nova identidade nem diluir a legibilidade.

### Acentos contextuais de marketplace
- Shopee: #EE4D2D.
- Mercado Livre: #FFE600.
- Amazon: #FF9900.
- SHEIN: #171717.
- AliExpress: #E43225.

As cores dos marketplaces são usadas apenas em contextos identificados e não devem sugerir endosso oficial. Luminar permanece como marca principal.

## 3. Typography

- Manter uma família de texto funcional, consistente e legível, com cobertura adequada ao português brasileiro.
- Definir papéis distintos para display / hero, títulos de seção, títulos de componente, corpo, labels e metadados.
- Títulos de destaque podem usar escala expressiva, peso, tracking, quebras de linha e contraste tipográfico para atuar como elemento de composição.
- Não limitar todas as páginas a tamanhos modestos, pesos 600 ou uma única família de sistema. A escolha tipográfica deve servir à direção de arte e permanecer coerente com a marca.
- Corpo: geralmente 14–16px em interfaces operacionais, com entrelinha confortável.
- Labels e metadados: 12–13px, contraste suficiente.
- Valores financeiros: numerais tabulares quando disponíveis.
- Fontes externas não são obrigatórias. Quando uma fonte customizada for escolhida, avaliar licença, carregamento, fallback, cobertura de caracteres e estabilidade de layout.

## 4. Layout & Spacing

- Usar grid de 12 colunas em telas amplas quando for útil; não obrigar toda página a uma largura máxima ou estrutura centralizada.
- Landing pages podem trabalhar full-bleed, com blocos assimétricos, camadas, sobreposições e grandes áreas de imagem.
- Páginas operacionais usam largura, densidade e alinhamento orientados à tarefa e ao volume real de informação.
- Escala de espaçamento baseada em múltiplos de 4px.
- Áreas de toque com pelo menos 44px.
- Bordas, raios e sombras fazem parte de uma linguagem visual coerente; usar conforme hierarquia e material, não como decoração automática.
- Em mobile, reorganizar a composição com intenção. Não apenas reduzir proporcionalmente um layout desktop; manter acessibilidade e evitar rolagem horizontal.

## 5. Components

### Navigation
- Marca Luminar sempre visível.
- Navegação principal curta e contextual ao hub atual.
- Não mostrar links de ferramentas avançadas antes da seleção do hub.
- Estados ativo, hover, focus e expansão devem ser visualmente claros.

### Hub cards
- Seller e Afiliado são escolhas de primeiro nível.
- Cada cartão apresenta uma frase objetiva sobre o resultado do hub.
- Cards não são a solução padrão para toda seção; preferir layouts editoriais, linhas, painéis, mídia, tabelas ou composições assimétricas quando forem mais adequados.
- A ação principal é clara e possui foco visível por teclado.

### Marketplace cards
- Nome e acento visual identificam o marketplace.
- Estado de integração deve ser explícito; presença no catálogo não significa integração conectada.
- Nunca exibir estado "conectado" sem confirmação do backend.

### Buttons and links
- Ação primária com contraste AA, texto direto e estados hover/focus/disabled.
- Ações secundárias em estilo discreto.
- Não usar controles que pareçam clicáveis sem ação real.
- Microinterações devem confirmar a ação e manter resposta rápida.

### Empty states
- Explicar o que ainda não está disponível e orientar o próximo passo.
- Não simular dados, vendas, comissões ou conexões reais.

## 6. Motion & Interaction

Motion é uma ferramenta de hierarquia, feedback, explicação e narrativa — não apenas fades genéricos e pequenos hovers.

Capacidades disponíveis, quando justificadas:
- Scroll-triggered reveals e sequências de entrada únicas.
- Sticky / pinned scenes com timeline scrubbed pela rolagem.
- Vídeo ou sequência de frames sincronizada ao scroll, com poster e fallback.
- Parallax e profundidade com camadas em intensidade moderada.
- Tipografia mascarada, revelação por linhas/palavras e transições de foco.
- Transições de cena com máscaras, sobreposição e painéis.
- Hotspots, SVG path drawing, visualização progressiva e indicadores de progresso.
- Zoom de imagem, tilt / perspectiva em dispositivos com hover e microinterações contextuais.
- Count-up apenas de valores reais, confirmados, com unidade e período definidos.

Regras:
- Landing pages podem ter movimento expressivo e uma sequência visual memorável.
- Interfaces de operação mantêm animação breve, seletiva e funcional; não atrasar tabelas, formulários, dados ou navegação.
- Prefira transform e opacity. Evite atualizar estado React a cada pixel de scroll.
- Respeitar prefers-reduced-motion e fornecer apresentação estática equivalente.
- Não bloquear nem sequestrar rolagem. O movimento deve funcionar para frente e para trás quando scrubbed.
- Limpar listeners, observers, timers, media callbacks e instâncias de animação.
- Detalhes de implementação e escolha de ferramentas estão em docs/OPEN_DESIGN_MOTION_PLAYBOOK.md.

## 7. Iconography & Imagery

- Lucide React, traço consistente, ícones acompanhados de rótulos quando a função não for óbvia.
- Imagens, vídeo, ilustração e visualização são recursos de composição de primeira classe quando relevantes — não devem ser evitados por padrão.
- Escolher mídia com intenção: tema, qualidade, crop, contraste, proporção, contexto, licença e performance.
- Preferir ativos próprios, autorizados ou gerados para a identidade do produto. Não reutilizar ativos de referências sem autorização.
- Evitar imagem genérica de banco que não tenha relação com a história ou tarefa.
- Não usar logotipos oficiais de marketplaces sem autorização; nomes textuais e acentos contextuais são suficientes.

## 8. Voice & Tone

- Português brasileiro como idioma inicial.
- Tom claro, profissional, próximo e sem jargão desnecessário.
- Preferir verbos de ação e explicações curtas.
- Distinguir sempre "planejado", "disponível", "conectado" e "validado".

## 9. Accessibility & Responsive Behavior

- HTML semântico, landmarks e hierarquia de headings.
- Contraste WCAG AA para texto e controles.
- Navegação por teclado e foco visível.
- Estados não comunicados apenas por cor.
- Layout validado em viewport mobile, tablet e desktop.
- Respeitar redução de movimento e zoom do navegador.
- Conteúdo deve continuar disponível e compreensível sem JavaScript, animações ou mídia opcional.
- Estados equivalentes para mouse, teclado e toque.

## 10. Product Constraints

- Os hubs Seller e Afiliado são independentes, com conta única.
- A lista inicial de marketplaces inclui Shopee, Mercado Livre, Amazon, SHEIN e AliExpress Brasil.
- Geração de imagens e vídeos para afiliados fica inicialmente limitada à Shopee.
- Capacidades e aprovações de API são específicas por marketplace.
- Não apresentar dados de demonstração como dados reais.
