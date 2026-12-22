# Runbook proposto — recuperação administrativa do slot do Estúdio

**Somente proposta rollback-only em CI descartável.** Não executar no Supabase hospedado. A geração paga e o scheduler continuam desligados. A recuperação não dá autorização para despachar novamente, nem para liberar uma reserva.

## Incidente

Um slot global pode permanecer ocupado após queda do processo ou resposta de aquisição/conclusão perdida. A idade do slot, sozinha, nunca permite retomada: o worker antigo pode estar realizando uma operação externa. Nenhuma API de browser, service_role ou scheduler tem permissão de recuperar o slot.

## Procedimento futuro, antes de qualquer ativação produtiva

1. Pausar novas admissões na infraestrutura e fechar o gate privado do banco por operação administrativa aprovada. Não encerrar jobs ou mudar créditos.
2. Identificar o processo que detém o slot; se a aquisição foi ambígua, identificar todos os processos candidatos. Confirmar encerramento efetivo, ausência de chamadas vivas e impossibilidade de retomada do processo antigo. Se for necessário, revogar o acesso daquele runtime. Se não for possível confirmar, **não recuperar**.
3. Registrar o incidente externo, incluindo responsável humano, horário de aquisição, horário de encerramento confirmado, verificação independente e evidências sanitizadas. O UUID do incidente identifica esse registro e o SHA-256 refere-se ao pacote exato de evidências revisado. Não registrar tokens, segredos, URLs privadas ou dados de usuário. A função SQL confia nesta atestação; não verifica o processo externo nem autentica o responsável humano.
4. Em conexão administrativa direta, identificar a impressão digital SHA-256 do token atual (sem revelar o token) e o horário de aquisição. O gate deve estar fechado. No piloto a função é invoker privada, restrita à sessão PostgreSQL `postgres`; não há wrapper REST.
5. Executar `luminar_media_internal.recover_orphaned_admission(incident_id, slot_sha256, evidence_sha256, reason, stopped_at)` com parâmetros do incidente revisado. Resultado `recovered`: grava evento e libera somente o slot exato na mesma transação. `already_recovered`: replay exato sem alteração. `stale`: outro estado venceu, voltar a investigar. Conflitos de evidência, gate aberto, timestamp anterior à aquisição ou futuro falham. Qualquer erro/resultado incerto mantém o gate fechado.
6. Conferir a linha append-only, cursor preservado, cooldown (mínimo de 60s), créditos e estados duráveis. Revisar jobs ambíguos por procedimento próprio; não inferir ausência de custo. A única reabertura aceitável é uma decisão operacional separada e autorizada, depois de confirmar encerramento e consistência. Nenhuma reabertura automática.


## Recuperação individual por conta — caminho proposto para o Estúdio

O procedimento anterior é exclusivamente o piloto global dormente. Para a arquitetura individual, nunca pausar ou recuperar as demais contas devido a uma lane órfã.

1. Em SQL administrativo direto, provisionar uma lane ausente com `luminar_media_internal.provision_account_recovery_lane(user_id)`; retorna true somente na criação, desligada. Replay não altera gate, token, cursor ou cooldown. Nenhuma ativação automática.
2. Parar novas admissões **somente na conta afetada**, confirmar encerramento efetivo de todos os processos candidatos e ausência de I/O vivo, seguindo os passos de atestação acima. Se não houver confirmação, manter a lane fechada.
3. Registrar um UUID de incidente único e evidência vinculada à conta afetada e ao digest do token atual (sem copiar o token). Chamar privadamente `luminar_media_internal.recover_orphaned_account_admission(user_id, incident_id, slot_sha256, evidence_sha256, reason, stopped_at)`, somente com sessão e papel de banco `postgres` no piloto. Sem RPC pública, sem service_role.
4. Conferir a linha em `luminar_media_internal.account_recovery_admission_incidents`, o cursor, as falhas, o cooldown (mínimo 60s ou o maior anterior) e gate fechado. Repetição exata retorna `already_recovered`; token alheio/stale não altera nada; UUID do incidente com outra conta ou evidência alterada é conflito. O histórico é append-only por trigger, não um log inviolável contra o owner.
5. Conferir que outras contas seguem capazes de adquirir/concluir. Nunca repetir geração externa ou liberar créditos por causa do incidente. Reabertura separada após aprovação e revisão do modo legado. Antes de liberar, implantar identidade administrativa individual, segregação de funções, evidência externa imutável, e exclusão mútua dos dois modos. Nenhum teste hospedado ou ativação autorizados nesta etapa.

## Limites

O registro interno impede UPDATE, DELETE e TRUNCATE acidentais, mas o proprietário do banco pode modificar o schema. Não é um log externo inviolável; antes de produção, integrar evidência durável externa, identidade administrativa individual, aprovação segregada e observabilidade do worker. A proposta não cria novos privilégios de API, não credita ou debita e não resolve a capacidade global de um slot. Testes usam apenas incidentes sintéticos com conexões independentes na stack CI.

## Exclusão dos modos de recuperação (proposta)

A política privada `recovery_execution_mode` inicia em `disabled`. Somente o owner `postgres`, via SQL direto em READ COMMITTED, pode chamar `set_recovery_execution_mode(expected, target)`. Não há REST wrapper. Transições diretas entre `legacy` e `account` são rejeitadas; um compare-and-set obsoleto retorna false.

- Antes da troca, parar o agendamento antigo, fechar a admissão do modo com a transição para disabled e confirmar encerramento de TODOS os runtimes antigos, inclusive rotinas sem lease. Consultas novas do modo anterior são rejeitadas, mas esta política não cancela I/O nem invalida snapshots já obtidos.
- Tokens existentes só podem ser liberados pela conclusão exata ou pelo procedimento de incidente. A abertura de qualquer modo é rejeitada enquanto houver token ativo de qualquer tipo. Nunca apagar tokens diretamente para trocar de modo.
- Depois da drenagem verificada, executar a transição administrativa de disabled para o modo autorizado. Os gates individuais ainda precisam de autorização separada. O modo legacy é exclusivo de piloto offline; não é fallback nem caminho normal.
- Aquisições em modo account usam locks compartilhados compatíveis entre contas e a linha individual; não há lock global exclusivo em operação normal. A pausa administrativa de todo o modo é excepcional, não procedimento para incidente de uma conta.
- Não executar no ambiente hospedado nesta etapa; validação somente em CI descartável.
