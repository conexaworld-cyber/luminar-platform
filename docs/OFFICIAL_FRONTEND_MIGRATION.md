# Migração do frontend oficial — 24/12/2026

## Alinhamento de cards do catálogo — 27/12/2026

Correção solicitada pelo fundador: cards de Produtos com dimensões uniformes por grade, mídia quadrada de tamanho estável (imagem inteira com `object-fit: contain`, inclusive foto pequena ou ausente), título com duas linhas reservadas, preço e comissão em linhas próprias e ações fixadas ao rodapé. Preservados design, conteúdo, fontes reais, botões e regras de consulta. Teste de geometria Chromium com ofertas sintéticas somente no harness, 1440/1024/390/320 px, mídias variadas/ausentes e preços de comprimento diferente; verifica dimensões, posicionamento, overflow, estado selecionado e foco. ECC e referências PyModel do commit fixado consultados; MCP não exposto neste host. Chromium local sem binário; Quality e Preview remotos pendentes. Nenhuma alteração de banco, API, crédito, credencial ou produção.


## Fluxo oficial de entrada — 27/12/2026

Decisão do fundador: site → login oficial → painel oficial. A antiga entrada `/affiliate` é um redirecionamento interno ao novo painel, inclusive após onboarding ou retorno por link antigo; links do rodapé passam pelo login com aba permitida. A prévia sem Auth disponibiliza acesso direto identificado, sem sessão e sem ofertas fictícias na aba Produtos; produção não abre o demo e falha fechada se Auth estiver desativado. Cadastro, recuperação, confirmação, revisão legal, autorização e preferência Seller permanecem operacionais nos destinos existentes. A visão anterior de ferramentas fica separada em `/affiliate/tools` para preservar o Garimpo avançado, sem ser destino de entrada. Seller e Estúdio autenticados continuam com seus módulos existentes até a integração visual correspondente. Nenhuma alteração de schema, credenciais, API, saldo ou flags. Branch `fix/official-login-flow`; gates remotos pendentes.


## Atualização visual oficial — 27/12/2026

Novo arquivo do fundador Luminar.zip: quatro HTML substituídos em docs/design-source; cinco mídias conferidas byte a byte e mantidas. Landing/login/planos mantêm rotas reais e rolagem nativa oculta; título principal acessível. Painel demonstrativo isolado atualizado com modos Afiliado/Vendedor, carteiras, busca/ordenação, paginação e conta, sem conexão a API ou pagamentos; produtos afiliados fictícios continuam suprimidos. Painel autenticado recebe cabeçalho e popover com conta real e saldo não informado (nenhuma compra habilitada), seletor para /seller existente e busca/ordenação/paginação compactas usando a ação Shopee, sem chamada por digitação. Layout Seller autenticado completo e demais integrações de comissões/pedidos/Estúdio permanecem pendentes. Nenhuma alteração de backends, gates, dados, preços, credenciais ou produção. Base PR #29 60be65c; scripts do demo e guard de catálogo verificados localmente; Chromium binário ausente e clone Git bloqueado por TLS (sem desabilitar TLS). CI e Preview do novo head pendentes; validação autenticada não realizada. ECC verification-loop consultada; MCP PyModel e wshobson não disponíveis neste host, fonte de Designer Skill não encontrada no caminho consultado. 


Decisão do fundador: os quatro arquivos fornecidos são a fonte visual canônica. Não criar novas telas, componentes visuais, fluxos ou estados de design não fornecidos. Adaptar apenas a integração funcional, os estados de verdade/segurança e links. O código legado não deve ser apagado nem os backends desativados até a substituição correspondente ser verificada. A produção continua intocada até aprovação expressa.

## Fontes
- `docs/design-source/landing.html`: index do ZIP; cinco mídias originais em `public/official/landing/` (vídeos sem faixa de áudio).
- `docs/design-source/login.html`, `painel.html`, `planos.html`: os HTML originais, somente referência; não executar scripts de demonstração ou servir esta pasta publicamente.
- Identidade: Figtree, grafite #121417, prata #D9DCE1, laranja #FF5A1F. Os anexos prevalecem sobre o antigo acento violeta.

## Matriz de migração

| Interface do anexo | Backend atual | Estado do novo frontend |
| --- | --- | --- |
| Landing | Rotas públicas, cadastro, legal | Integrada em / na branch; URLs de artefato substituídas; testemunho não comprovado substituído por texto neutro. |
| Login e-mail/senha | loginAccount, confirmação, consentimento, perfil, cookies | Integrada em /login; ação existente sem mudança. |
| Recuperação e cadastro | requestPasswordRecovery, registerAccount | Links reais; telas próprias ainda não fornecidas. Preservar originais até recebê-las. |
| Login Google/GitHub; lembrar de mim | Sem contrato verificado | Inativos; não simular OAuth nem alterar persistência de sessão. |
| Planos Core, Advanced, Max | Catálogo/entitlements internos, sem checkout liberado | /planos; preços e vantagens do anexo provisórios; sem cobrança, contratação ou mudança de plano. |
| Painel | getWorkspaceShellAccount, signOutAccount | Candidato /affiliate/official protegido pelo layout existente; conta real; não substituir /affiliate antes dos gates. |
| Produtos | searchShopeeGarimpo | Destaques, pesquisa e paginação Shopee no grid oficial; gates, quota e autorização intactos. Cards mapeiam ofertas normalizadas, seleção local e feedback de link indisponível; nenhum link pessoal. |
| Estúdio | briefing, geração gated, biblioteca privada, workers | Formulário oficial integrado ao briefing local, pesquisa com gate, seleção de produto do Garimpo, 8s/9:16, exportação TXT e biblioteca existente. Modelos editoriais não representam motores; histórico recente de jobs reais conectado sob gate descartável, estados e download direto de asset elegível pela biblioteca; produção, mídia e cobrança continuam fechados. CI/renderização do incremento pendentes. |
| Carteira financeira, canais, pedidos, insights, indicação, saque | Nenhum backend de comissões/pagamentos verificado | Sem dados; não confundir saldo em reais com créditos de geração. Não exibir números, links simulados ou promessas de ganho. |

## Backlog de interfaces ausentes no anexo (aguardar desenho oficial)
- [ ] Cadastro completo, confirmação de e-mail, recuperação, atualização de senha, onboarding/seleção de hub e aceite legal.
- [ ] Seletor de workspace, estado de autorização e conta/privacidade (exportação, exclusão e revisão).
- [ ] Catálogo Seller: listar, criar, editar, arquivar, importar/exportar; layout Seller específico.
- [ ] Garimpo: estados de paginação, filtros completos, favoritos, detalhes, fontes/intervalos e indisponibilidade dos sinais; UX oficial de atribuição pessoal quando autorizada.
- [ ] Estúdio: briefing, biblioteca privada, exportações, jobs em andamento/falhas/reconciliação, histórico, créditos de criação e limites. O protótipo de vídeo oferece durações incompatíveis com o contrato de 8s; mapear apenas opções reais.
- [ ] Telas legais, administrativas e diagnóstico: preservar acesso existente; não promover ferramentas internas à navegação pública.
- [ ] Aprovar preços comerciais, canais de contato e catálogo de planos antes de checkout; implementar backend só mediante decisão comercial.
- [ ] Obter telas oficiais para funções ainda ausentes e completar integrações das telas já desenhadas (inclusive carteira/canais/pedidos/insights/indicação).
- [ ] Revisar responsividade, contraste, foco, movimento reduzido e imagens nas quatro superfícies; executar Quality e testes autenticados no sandbox; depois solicitação explícita de merge/deploy.

## Observações
A adaptação usa o HTML/CSS original com estilos isolados, markup estático confiável, e React/Server Actions nos fluxos que recebem dados do usuário. Não há execução de JS arbitrário dos anexos, alterações de schema, credenciais, flags, quotas, pagamento, deploy ou geração. O painel candidato é um primeiro recorte, não a implementação completa dos sete módulos. As páginas antigas sem anexo permanecem disponíveis pela rota existente.

## Validação local do incremento
- TypeScript e build Next.js aprovados; ESLint sem erros (avisos existentes e de fonte externa); cache local de ferramentas de terceiros excluído do lint porque não é código da aplicação.
- Vitest: 808 aprovados, 13 ignorados condicionalmente, 70 arquivos aprovados e 2 ignorados.
- Smoke HTTP do build local: /, /login, /planos, /affiliate/official e /affiliate/official?tab=carteira retornaram HTML esperado sem URLs de artefato.
- PyModel MCP 0.27.0 local: preflight, contexto, roteamento, referência e review_and_gate responderam. Review: 13 arquivos, 0 bloqueios, 2 avisos sobre transições de largura/margem do anexo. Resultado NOT_VERIFIED: contraste, overflow e renderização não verificados.
- Chromium não instalado: download bloqueado por HTTP 403. Playwright não executado; testes atualizados e aguardando ambiente com navegador. Nenhum teste autenticado real, chamada Shopee de produção, teste de carga ou alteração de banco. Sem PR/CI remota ou deploy.

## Correção solicitada pelo fundador
Os elementos, textos, interações, botões e arranjos dos anexos não devem ser alterados para fins de redesign. Restaurado o login original (Google/GitHub clicáveis com feedback honesto, lembrar de mim marcado e alternável) e a landing original com animações. A preferência lembrar de mim agora controla a duração dos cookies Supabase no login e refresh; não armazena senha. A recuperação, termos e privacidade usam as rotas existentes. Cadastro acessível pela ação de ajuda já desenhada. Landing, login, planos e painel interligados por URLs locais. No preview sem autenticação, o painel original completo está em /affiliate/official/demo com a indicação original “Dados de exemplo”, estritamente isolado de APIs e bloqueado em produção ou quando Auth estiver habilitado. Links de exemplo usam example.invalid. A sessão real segue as regras existentes e o painel autenticado ainda aguarda integração integral dos módulos originais. OAuth real não foi configurado, e o depoimento do anexo não foi independentemente verificado. Não habilitar provedores, APIs pagas ou produção por esta mudança.

## Ajuste visual autorizado: rolagem discreta
Ocultar indicadores da barra vertical de rolagem do documento e do menu lateral oficial (desktop), preservando rolagem nativa por mouse, touch e teclado. O menu lateral é um contêiner independente em toda a sua área, com contenção vertical para não transferir o movimento para o conteúdo principal no limite. Sem interceptar a roda com JavaScript; sem mudar o layout mobile, os anexos originais, o backend ou os fluxos. A mesma regra é compartilhada pelo aplicativo e pelo painel demonstrativo. TypeScript, lint sem erros, build e smoke HTTP aprovados; revisão estática PyModel sem achados. Teste Playwright de roda do mouse adicionado; validação renderizada ainda não executada localmente.

## Ajuste visual autorizado: cabeçalho compacto
O cabeçalho sticky do painel recolhe ao ultrapassar 64 px de rolagem do documento e restaura próximo ao topo (12 px), com transição de 240 ms e histerese. O breadcrumb Luminar some, o título da tela permanece visível inclusive no celular e Gerar link reduz mantendo área de toque de 44 px em dispositivos touch. Movimento reduzido elimina a transição. Sem mudança nos handlers, backend, permissões ou anexos originais. A indicação de demonstração saiu do cabeçalho e permanece na área da conta no desktop e no conteúdo mobile; o demo continua isolado e bloqueado em produção. TypeScript, build, lint sem erros e smoke do handler compilado/limiares aprovados; testes E2E incluídos, execução local indisponível por ausência do executável Chromium.


## Catálogo real na aba Produtos — 24/12/2026
A aba autenticada reutiliza `searchShopeeGarimpo` (destaques na primeira entrada, busca explícita, paginação com tamanho/ordem negociados, reinício menor quando oferecido). Não consome quota em SSR, prefetch ou ao navegar fora da aba. Mantém os cards, o filtro de marketplace, ordenação e seleção local do design oficial; somente Shopee oficial, preço em BRL, comissão estimada retornada pela API e imagem de host Shopee permitido com fallback. Ausências não são convertidas em zero, nem comissão calculada artificialmente; fonte/cache/horário e erro são informados. A ordenação é sobre a página retornada. A seleção é apenas em memória e da página atual; links individuais não são gerados. A aba Produtos do demo isolado deixa de exibir cards fictícios e informa indisponibilidade do catálogo real; outras telas demo permanecem intactas. Sem mudança em flags, credenciais, SQL, cotas ou atribuição, sem POST pago. 89 testes focados passaram (adapter, gates, quota e integração de apresentação); build/TypeScript e lint sem erros, smoke compilado confirmou demo sem cards fictícios e bloqueado em produção. E2E real do novo layout não executado: autenticação e credencial exclusivas de produção; não transferir ao preview. Validação de UI autenticada e publicação dependem de autorização do fundador.


## Etapa 2 — interface de gerenciamento de links (27/12/2026)

`painel.html` contém `open-link` (Gerar link) e `selgo` (Gerar links), mas não uma tela de histórico com etiquetas, favoritos, filtros e remoção. Backend pessoal de geração/histórico/gerenciamento preparado em PR #34, com gate descartável e sem conexão real. Não adicionar tela ou simular dados. Integrar primeiro os controles oficiais de seleção e geração em ambiente seguro; gerenciamento visual aguarda design do fundador. Nenhum anexo ou comportamento existente alterado neste incremento.

## Etapa 2 — seleção do Garimpo e geração de links (27/12/2026)

Os cards autenticados de Produtos e a barra de seleção oficial agora chamam a action individual/lote somente com o gate descartável e catálogo liberado. Layout, textos dos botões, seleção por página, busca e ordenação preservados. Feedback de processamento, sucesso parcial, falhas, cópia e card de fallback selecionável quando clipboard é negado; sem links fictícios. No ambiente hospedado os controles mantêm feedback explícito de indisponibilidade. O Gerar link do cabeçalho (entrada manual de URL), demo isolado, Seller e histórico visual não foram alterados. Três testes Playwright exercitam mock de servidor no componente React real, sem conta real; execução visual remota pendente. PyModel referência de interação consultada, sem runtime MCP e sem Chromium local.

## Etapa 2 — gerador manual do cabeçalho (27/12/2026)

O botão `open-link` do painel autenticado abre o modal de `painel.html`, com Endereço do produto, Marketplace, Fechar e Gerar link, mantendo os cinco marketplaces do anexo. Apenas Shopee possui contrato de geração pessoal descartável; outros têm feedback explícito. Saída curta validada e botão Copiar, sem simulação de resultado. Diálogo nativo usa as classes e tokens oficiais, com fechamento por Escape e contenção de foco; resposta atrasada descartada ao fechar. Preview demonstrativo original intacto. Testes unitários verdes; E2E sintéticos compilados, screenshots não verificados localmente (Chromium ausente). Não há layout fornecido para histórico visual.
