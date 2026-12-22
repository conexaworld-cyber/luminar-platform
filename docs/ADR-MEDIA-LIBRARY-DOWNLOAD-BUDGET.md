# ADR — Orçamento técnico de downloads privados por conta

Status: proposta rollback-only, PR #23; sem liberação hospedada ou definição comercial.

## Contexto

O Estúdio deve manter cada usuário independente. Um volume de downloads repetidos não pode bloquear o trabalho de outra conta nem consumir créditos de geração. O adaptador existente entrega bytes privados, validados por tamanho e SHA-256, e revalida a autorização após I/O; cada arquivo é limitado a 10 MiB (imagem) ou 50 MiB (vídeo).

## Decisão

- Um registro privado por UUID de Auth, RLS sem policies de acesso direto, FK com remoção em cascata quando a identidade é removida. Combina todos os workspaces da mesma conta; nunca combina contas.
- Janela técnica provisória de 60 segundos a partir da primeira admissão, 12 pedidos e 100 MiB de bytes admitidos. Reset preguiçoso quando a conta volta a solicitar. A linha é bloqueada brevemente durante a atualização, sem lock de outra conta ou lock durante Storage.
- RPC público SECURITY INVOKER com EXECUTE apenas authenticated, chama definer em schema não exposto, search_path vazio, que valida JWT/sessão, membership, entitlement, legal, titular e captura por meio da visibilidade privada. Primitive interno SECURITY INVOKER, sem EXECUTE para anon/authenticated/service_role. Nenhum input de identidade, bytes ou hora vindo do browser. O próprio usuário autenticado pode esgotar apenas sua própria cota por chamadas diretas à admissão.
- Sem consulta a preço ou mutação de créditos. A listagem não consome cota. Reserva técnica é consumida antes de ler Storage; não é reembolsada automaticamente por falha ou resposta incerta. Não é uma reserva monetária.
- HTTP 429 Retry-After 60, private no-store, somente após autorização de asset próprio; erros de identidade, asset e acesso continuam 404 genérico. HEAD não lê arquivo.
- Manter o gate local fechado em todo ambiente hospedado; antes de promover, revisar advisors de segurança e performance, retenção e testes de carga.

## Consequências

O orçamento limita volume admitido por janela, não velocidade em tempo real, número estrito de downloads ativos ou capacidade de infraestrutura. Rajadas em torno de fronteiras e memória agregada continuam riscos de capacidade; medir com dados sintéticos e desenhar limites em voo por conta sem depender de um semáforo global. Não prometer 500 downloads completos ou 500 gerações reais simultâneas com base nas provas de admissão de banco. Nenhuma cobrança ou limite de assinatura foi aprovado por esta decisão.

## Incremento: vagas de entrega de aplicação

- Até duas vagas por UUID de conta, em schema independente `luminar_media_delivery`, RLS e nenhuma permissão direta de tabela para service_role ou browser. RPCs invoker públicas somente service_role, definer privado com search_path vazio e verificação de claim service_role. O adapter verifica a autorização de asset com JWT do usuário antes do RPC privilegiado; a vaga não é autorização para mídia. O orçamento de bytes segue no RPC authenticated, após a vaga.
- Cada operação gera UUID aleatório novo, não reutilizável por contrato. Um lock de linha de conta durante aquisição/liberação; liberação CAS por UUID da conta e token atual, idempotente em repetição (false). Não há lock durante I/O, TTL ou takeover automático; idade não comprova fim da operação. Erro antes da entrega libera vaga confirmada; resposta ambígua de aquisição ou liberação e processo interrompido podem reter vaga até futura recuperação administrativa atestada. Não abrir comercialmente sem procedimento operacional de recuperação.
- Entrega usa ReadableStream com highWaterMark 0 e fatias de 64 KiB após verificar integralmente o arquivo privado. Libera vaga quando o runtime drena ou cancela corpo; não garante recebimento de último byte pelo navegador nem limita memória de buffers downstream. Arquivo completo permanece em memória durante preparação, o que exige benchmark. Nova revogação não desfaz dados já autorizados/entregues.
- 429 Retry-After 5 quando duas vagas ocupadas antes de consumir orçamento técnico. 429 Retry-After 60 permanece para orçamento. Sem cota compartilhada, crédito ou mudança de planos. Se falha de recuperação afetar uma conta, nenhuma outra espera. A prova de 500 vagas simultâneas no banco não é prova de 500 streams ou geração real.

## Incremento: recuperação administrativa atestada

Somente conexão direta `postgres`, em READ COMMITTED; sem RPC público ou permissão service_role. Não existe endpoint administrativo ou recuperação automática. Procedimento em banco descartável:

1. Identificar a conta e vaga exatas no ambiente isolado. Registrar incidente UUID, digest SHA-256 do token UUID canônico e digest SHA-256 da evidência operacional em armazenamento separado e protegido. Nunca copiar tokens, credenciais ou mídia em tickets/logs.
2. Pausar novas admissões da conta com `set_account_pause(user_id, revisao_atual, true)`. Conferir evento e revisão gravados. A pausa não encerra entregas existentes. Outras contas continuam independentes.
3. Verificar externamente que o worker e a entrega exata terminaram, inclusive I/O pendente. Idade, timeout ou falta de resposta não comprovam término. Sem comprovação, manter a pausa, escalar para operação.
4. Chamar `recover_orphaned_slot` com a revisão pausada, incidente e digests, motivo e hora real de término. O banco valida intervalo temporal e apenas a vaga correspondente; outra vaga fica intocada. Repetição idêntica retorna already_recovered; evidência divergente falha. Se a entrega normal liberou primeiro, stale não autoriza tocar a outra vaga. Token recuperado não pode voltar a adquirir.
5. Conferir histórico e avaliar segurança das entregas restantes antes da retomada explícita por CAS da revisão. Liberação normal permanece possível durante pausa.

O registro é append-only por DML, inclusive TRUNCATE, não inviolável contra DDL do dono. A declaração do operador não é comprovação automática de término nem identificação individual forte (ator postgres). Não copiar dados pessoais desnecessários; política de retenção/eliminação, segregação de administração, rastreabilidade externa, revisão e benchmark ainda são pré-requisitos de produção. Sem mudança de créditos, preços ou capacidade de geração. SQL continua proposta rollback-only.
