# Open Design — Estúdio de Conteúdo (Luminar Afiliado)

### 2026-12-22 — Estúdio: duas entregas em voo por conta (PR #23)

- Base validada `0534c7edd1fb5209fa007c1f004f8dc4822d3e59`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51153118581) 693 unitários, 10 decoder, 50 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51153118242) 724 pgTAP, HTTP 200/429/404 e 500 contas; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51153118201); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7965378200).
- Proposta rollback-only/service-only: duas vagas de entrega de aplicação por UUID de conta, tokens aleatórios gerados exclusivamente no servidor, schema privado RLS e CAS de liberação por conta/token. Sem fila/lock global, sem TTL/takeover por idade. JWT de usuário e descritor próprio antes de obter vaga; orçamento de bytes continua independente e só é consumido depois da admissão. Falha antes de entregar libera vaga confirmada; stream em fatias de 64 KiB libera ao drenar/cancelar; revalidação antes da entrega dos bytes. 429 no-store/Retry-After 5 para vaga ocupada, 404 alheio. Sem créditos. Resposta ambígua ou processo morto pode deixar vaga órfã; recuperação administrativa com atestação ainda pendente, não liberar por tempo. Não mede recebimento da última parcela pelo cliente nem memória global, pois Next/proxy/rede podem bufferizar; arquivo completo segue verificado em memória antes de entrega. Limite técnico experimental, não de assinatura.
- Testes previstos: EOF/cancelamento/falhas, cota não consumida quando ocupado, ACL e CAS, navegação autenticada real, 500 vagas distintas, B progride durante lock A e terceiro A rejeitado. Gates pendentes no novo SHA. Não há migration hospedada, API paga, GPU, merge ou deploy.
- Próximo: evidência de recuperação de vaga órfã (pausa/atestação/auditoria), benchmark sintético de memória/transferência e retenção; filtro completo e wake independente.


### 2026-12-22 — Estúdio: orçamento de downloads por conta (PR #23)

- Base validada `613b7359184cc31d46f6f99905c2182e5494a6a2`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51151230418), [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51151230654) 704 pgTAP, E2E real local da biblioteca e 500 contas sintéticas; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51151230433); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7965090806).
- Proposta rollback-only: uma linha privada RLS por UUID de conta (todos os workspaces daquela conta), janela técnica de 60s a partir da primeira admissão, máximo provisório de 12 pedidos e 100 MiB de bytes registrados; cada arquivo mantém 10/50 MiB. JWT e asset próprio capturado verificados antes de incrementar; tamanho vem do registry, não de entrada. Lock curto exclusivo da conta, nenhuma trava durante Storage, nenhum débito, sem retry ou devolução automática de cota. 429 no-store/Retry-After 60 somente para asset autorizado; 404 uniforme para alheio/indisponível; HEAD não consome. Listagem não usa orçamento. Não é limite de plano, SLA, velocidade de banda nem número máximo estrito de downloads em voo; janela pode permitir rajada entre fronteiras. Ver [ADR](./ADR-MEDIA-LIBRARY-DOWNLOAD-BUDGET.md).
- Testes previstos: ACL/RLS, cota de bytes e pedidos, reset por conta, ausência de débito, HTTP autenticado 200/429 sob contenção, 404 alheio, 500 linhas independentes (10 conexões) e B admitido enquanto A tem lock. Gates pendentes no novo SHA. Gate local descartável, sem alteração hospedada, API paga, GPU, merge ou deploy.
- Próximo: benchmark sintético de capacidade de entrega/memória e limites em voo sem dependência global; política de retenção, filtro de histórico completo e transporte de wake independente.


### 2026-12-22 — Estúdio: E2E autenticado da biblioteca (PR #23)

- Base validada `255584e51344b929aa54bfba5740da040386b1ce`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51144478396) 686 unitários (12 condicionais), decoder real, 50 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51144478186) 704 pgTAP, JWT/Storage reais locais, 500 claims/tokens; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51144478223); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7964148918) (Quality concluiu depois desse comentário).
- Novo E2E em Chromium + Next build/start + Supabase local descartável: usa arquivo PNG sintético já capturado, login real via formulário e duas sessões de contas distintas em contextos isolados. Verifica navegação Estúdio/biblioteca, bytes do attachment pelo endpoint e clique de download, no-store/nosniff, filtros e reload, anônimo, UUID inválido/desconhecido, membro ativo de mesmo workspace sem acesso a mídia alheia, seletor adulterado, revogação da membership e da sessão do navegador, saldo e ledger sem mutação. Executa exclusivamente na CI local, com gate fechado no hosted. Não cria migration nem altera lógica comercial. Gates deste incremento pendentes.
- Próximo: limitar volume e banda por conta sem interferência entre usuários; revisar retenção, filtragem de histórico inteiro e transporte de wake isolado. Nenhuma API paga, GPU, migração remota, merge ou deploy de produção; benchmark real de providers e de entrega ainda pendente.


### 2026-12-22 — Estúdio: interface da biblioteca e download local (PR #23)

- Base validada `19c1d7d6942ee410cfe4dc291a12453be0b1d00c`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51103298538) 675 unitários, 10 decoder, 46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51103298504) 704 pgTAP, JWT/Storage reais locais, 500 claims/tokens; [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/51103298638); [evidência](https://github.com/conexaworld-cyber/luminar-platform/pull/23#issuecomment-7957966238).
- Interface server-rendered no Estúdio: estado fechado, vazio, indisponível e autorizado; listagem de metadados, filtro explicitamente restrito à página atual e keyset de 20 itens (+1 para detectar próxima página). Sem mídia inventada, miniaturas ou URL assinada. Rota GET de attachment usa cookie apenas como seletor, JWT verificado, membership e RPC privado que revalida sessão/entitlement/aceites/titular/captura; resposta genérica 404 no-store para falhas. Gate exclusivo de CI descartável, URL loopback, Auth válido, nunca Vercel. Nenhuma cobrança na consulta/download.
- Testes de contrato, rota com mocks e navegação fechada em três larguras; regressão do DB/Storage sob JWT real. Rota autenticada completa em navegador com banco local, filtragem de histórico inteiro, thumbnails privados, rate/bandwidth e benchmark de downloads ainda pendentes. Nenhuma ativação hospedada, migração remota, API paga, GPU, merge ou deploy. Gates deste incremento pendentes no novo SHA.
- Próximo: E2E autenticado com mídia sintética local; controlar banda/limites por conta, revisar retenção; depois transporte de wake isolado. Não prometer SLA de provider.


**Jobs de mídia e reserva atômica • 21/12/2026 · PR #23:** proposta SQL `supabase/proposals/media_generation_jobs.sql` + 35 assertions pgTAP em transação revertida, sem migração. Tabela privada, gate desligado, entrada trusted-only com sessão/titular/membership gravável, entitlement/aceites atuais, preço e quota ativos. Lock do entitlement serializa criação por workspace; identidade e fingerprint iguais ao contrato TypeScript. Job, reserva, ledger e quota confirmados ou revertidos juntos; replay não cobra novamente, conflito não adota reserva órfã. A proposta revoga reserva solta autenticada apenas dentro do teste. Não há UI, worker, captura/estorno vinculados ao job, armazenamento de mídia ou acesso hospedado. Próximo: testar simultaneidade real e completar outbox/claim e liquidação; revisar retenção e gerar migração via CLI fixada somente depois. Links Shopee seguem pausados.

**Validação do código `d9557eb812abcbd8c3f5ca6f2262885c87ce898f` (21/12/2026):** [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465966) aprovado (338 unitários, 33 novos, 46 E2E, lint sem erros/2 avisos, tipos e build); [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465807) aprovado em ambiente isolado; [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50720465756) aprovado em runner, não instalação local. [Preview READY](https://luminar-platform-l14rghfau-conexa-ia.vercel.app/affiliate/studio), sem mudança visual. PR #23 aberta, nenhuma migração hospedada, preços, flags, chamada externa ou merge. Próximo: persistência e reserva vinculadas atomicamente em banco local.

**Contrato de geração de mídia • 21/12/2026 · PR #23:** implementado `src/lib/affiliate/media-generation-job.ts` (preparação e máquina de estados puras), com identidade SHA-256 por workspace/titular/chave, fingerprint do pedido normalizado, catálogo de ações existente; vídeo de 8s/9:16, sem preço no cliente. Exige reserva confirmada antes do despacho, resultado privado verificado antes de captura e comprovante de liquidação antes do estado terminal. Timeout incerto exige reconciliação; não reenvia nem estorna automaticamente. Testes de contrato adicionados; sem endpoint, worker, integração, migração, persistência, cobrança ou alteração da interface. Preços e flags permanecem fechados. Próximo: persistir jobs e outbox/ledger em transação atômica local e verificar isolamento, concorrência e reconciliação antes de integrar provedores. Links reais seguem pausados. Etapa anterior no SHA `997d9bb`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506345) 305 unitários/46 E2E; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506374) e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50719506375) aprovados.

**Estúdio de Conteúdo • 21/12/2026 · [PR #23](https://github.com/conexaworld-cyber/luminar-platform/pull/23):** briefing editorial local para vídeo, imagem e legenda, com canal, benefício, estrutura sugerida, cópia e download TXT; alterações invalidam a saída anterior. Sem modelo, banco, publicação, mídia gerada ou cobrança. Preview do código `7ec0a49` verificado na Vercel. A validação de links reais permanece pausada a pedido do titular até acesso à conta proprietária da API existente; não cadastrar nova chave. Próxima etapa independente: contrato de geração de mídia e reserva idempotente, mantendo provedor, preços e flags desligados até autorização e validação. Regra: somente imagens/vídeos de afiliados Shopee podem consumir créditos.

**Incremento 20/12/2026:** o Garimpo encaminha somente o nome público do produto, limitado a 100 caracteres, para o campo editável. O benefício continua manual; o briefing não chama modelos nem reserva créditos.

**Status:** estrutura inicial de interface e fluxo conceitual no branch. Não há geração real de mídia, chamadas a modelos ou consumo de créditos.

## Objetivo

Ajudar o afiliado a organizar a criação de materiais de divulgação a partir de um produto, sem transformar o processo num painel complexo de configurações técnicas.

## Princípio

O afiliado deve conseguir entender o que será criado, para qual canal e com quais informações antes de qualquer operação que consuma créditos.

## Posição no produto

Luminar Afiliado → Estúdio de Conteúdo → briefing do material → prévia/resultado → biblioteca.

O Estúdio é uma ferramenta do hub Afiliado. Não deve ser confundido com publicação automática ou com uma capacidade oferecida igualmente por todos os marketplaces.

## Estrutura inicial

- Seleção/contexto do produto.
- Definição do benefício ou mensagem principal.
- Escolha do formato e canal de divulgação.
- Briefing textual.
- Prévia conceitual para vídeo, imagem ou legenda.
- Explicação clara do que falta antes de gerar ou publicar.

## Contrato de produto a definir antes da geração real

- Entrada: produto, imagem de referência autorizada, texto e instruções do usuário.
- Saída: tipo de ativo, dimensões, duração, proporção, formato e estado de processamento.
- Histórico: versão do briefing, modelo utilizado, status, timestamps, custo/consumo e resultado.
- Créditos: entitlement Afiliado, saldo, reserva atômica, captura em sucesso e estorno em falha/cancelamento.
- Segurança: validar upload, direitos de uso, limites de tamanho, conteúdo e retenção.
- Publicação: não publicar nem distribuir automaticamente sem autorização e integração oficial correspondente.

Os parâmetros finais de duração, modelos, preços e créditos precisam ser confirmados antes da implementação de geração. A prévia visual não deve prometer duração ou resultado final que o contrato ainda não garante.

## Direção visual e interação

- Manter o acabamento premium da Luminar, mas priorizar fluxo claro e foco no material.
- Uma ação primária por etapa.
- Progressive disclosure para opções avançadas.
- Mostrar claramente o que é briefing, prévia, geração e publicação.
- Não exibir saldo ou consumo fictício.
- Estados de loading, falha, cancelamento e sucesso precisam refletir operações reais.
- Respeitar teclado, foco, touch, mobile e prefers-reduced-motion.

## Não implementado

- Geração de imagem/vídeo por IA.
- Integração com provedores/modelos.
- Biblioteca persistida de mídia.
- Reserva/captura/estorno de créditos.
- Upload/armazenamento de arquivos.
- Publicação em marketplace/social.
- Automação e workers.

## Próximas etapas

1. Definir contrato de criação e estados do job.
2. Escolher modelos/provedores com comparação real de qualidade, custo e latência.
3. Definir limites de upload, moderação, direitos e retenção.
4. Integrar entitlement e ledger de créditos com operações atômicas.
5. Criar workers idempotentes, retries e observabilidade.
6. Implementar geração atrás de feature flag e testes de contrato.
7. Só então habilitar ações reais de exportação/publicação com consentimento explícito.

## Critérios de aceite

- [x] Rota e estrutura inicial do Estúdio presentes no branch.
- [x] Interface não afirma que mídia foi gerada nem consome créditos.
- [ ] Contrato de job e modelo de custos aprovado.
- [ ] Entitlement e ledger de créditos integrados.
- [ ] Geração real com testes, moderação e observabilidade.
- [ ] Exportação/publicação apenas com permissões confirmadas.
