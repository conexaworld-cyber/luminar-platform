# Luminar — Design System

> Category: Commercial Intelligence & SaaS
> Uma plataforma multimarketplace de inteligência comercial que transforma operações complexas em decisões simples.

## 1. Visual Theme & Atmosphere

A Luminar deve transmitir clareza, confiança e precisão. A interface parte de uma tela branca, superfícies neutras, contraste tipográfico alto e acentos discretos. A sensação é de uma ferramenta profissional e ágil, nunca de um painel carregado de indicadores.

O princípio orientador é: **muita capacidade por trás, pouca complexidade na frente**. A navegação revela primeiro os hubs e tarefas principais; filtros, configurações e operações avançadas aparecem no contexto em que são necessários.

## 2. Color Palette & Roles

### Identidade Luminar
- Canvas: `#FFFFFF` — fundo principal.
- Surface: `#FAFAFA` — superfícies secundárias.
- Surface Elevated: `#FFFFFF` — cartões e menus.
- Text Primary: `#171717` — títulos e conteúdo principal.
- Text Secondary: `#666666` — descrições e metadados.
- Border: `#E5E5E5` — divisórias e contornos.
- Brand Accent: `#6558D3` — acento provisório da identidade Luminar; deve ser validado antes do lançamento da marca.

### Acentos contextuais de marketplace
- Shopee: `#EE4D2D`.
- Mercado Livre: `#FFE600`.
- Amazon: `#FF9900`.
- SHEIN: `#171717`.
- AliExpress: `#E43225`.

As cores dos marketplaces são usadas apenas em contextos identificados e não devem sugerir endosso oficial. Luminar permanece como marca principal.

## 3. Typography

- Família primária: pilha de sistema `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.
- Títulos: peso 600–650, entrelinha compacta e tracking levemente negativo em tamanhos grandes.
- Corpo: 14–16px, entrelinha confortável.
- Labels e metadados: 12–13px, contraste suficiente.
- Valores financeiros: numerais tabulares quando disponíveis.
- Evitar fontes remotas obrigatórias na primeira carga.

## 4. Layout & Spacing

- Conteúdo com largura máxima de 1200px em páginas de visão geral.
- Grid de 12 colunas em telas amplas; cartões empilham em telas estreitas.
- Escala de espaçamento baseada em múltiplos de 4px.
- Áreas de toque com pelo menos 44px.
- Bordas discretas; raio padrão de 12–16px.
- Sombras raras e suaves; preferir hierarquia por espaço e borda.
- Em mobile, navegação e conteúdo devem permanecer utilizáveis sem rolagem horizontal.

## 5. Components

### Navigation
- Marca Luminar sempre visível.
- Navegação principal curta e contextual ao hub atual.
- Não mostrar links de ferramentas avançadas antes da seleção do hub.

### Hub cards
- Seller e Afiliado são escolhas de primeiro nível.
- Cada cartão apresenta uma frase objetiva sobre o resultado do hub.
- A ação principal é clara e possui foco visível por teclado.

### Marketplace cards
- Nome e acento visual identificam o marketplace.
- Estado de integração deve ser explícito; presença no catálogo não significa integração conectada.
- Nunca exibir estado "conectado" sem confirmação do backend.

### Buttons and links
- Ação primária com contraste AA, texto direto e estados hover/focus/disabled.
- Ações secundárias em estilo discreto.
- Não usar controles que pareçam clicáveis sem ação real.

### Empty states
- Explicar o que ainda não está disponível e orientar o próximo passo.
- Não simular dados, vendas, comissões ou conexões reais.

## 6. Motion & Interaction

- Motion é funcional: feedback de foco, hover e transições curtas.
- Priorizar opacity e transform.
- Respeitar `prefers-reduced-motion`.
- Não animar números ou indicadores como se fossem dados ao vivo.

## 7. Iconography & Imagery

- Lucide React, traço consistente, ícones acompanhados de rótulos quando a função não for óbvia.
- Evitar imagens decorativas que aumentem ruído visual.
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

## 10. Product Constraints

- Os hubs Seller e Afiliado são independentes, com conta única.
- A lista inicial de marketplaces inclui Shopee, Mercado Livre, Amazon, SHEIN e AliExpress Brasil.
- Geração de imagens e vídeos para afiliados fica inicialmente limitada à Shopee.
- Capacidades e aprovações de API são específicas por marketplace.
- Não apresentar dados de demonstração como dados reais.
