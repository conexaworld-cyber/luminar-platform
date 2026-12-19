# Plano ECC — Carteira e ledger de créditos

## Arquitetura reutilizada

A main já possui uma estrutura de créditos por workspace e hub. Esta PR não cria carteiras ou ledgers paralelos:

- `workspace_hub_credit_accounts`: saldo total e reservado por workspace + hub; disponível = total - reservado.
- `workspace_hub_credit_reservations`: reservas com chave de idempotência e estados reserved/captured/released.
- `workspace_hub_credit_ledger`: trilha append-only com eventos grant, adjustment, reserve, capture e release.
- `workspace_hub_action_prices`: custo por ação, mantido por backend confiável e vazio por padrão.
- `reserve_hub_action_credits`: consulta o preço ativo no banco e reserva atomicamente, sem aceitar créditos/custo enviados pelo browser.
- `settle_hub_action_credit_reservation`: captura/libera a reserva e só pode ser executada por `service_role`.

## Contrato TypeScript

O cliente informa somente hub, actionKey e idempotencyKey. Workspace é derivado da sessão e da seleção validada pelo servidor. O preço vem do catálogo `workspace_hub_action_prices`; quantidade, custo, saldo e workspace não são parâmetros autoritativos enviados pelo cliente.

A consulta de saldo lê `workspace_hub_credit_accounts` através da sessão autenticada e da RLS de membership, calculando disponível como `balance_credits - reserved_credits`.

## Valores comerciais não definidos

Nenhum plano, preço, cota, saldo inicial, custo de geração ou provedor de billing foi presumido. O catálogo de ações começa sem preços ativos. Sem preço ativo, a reserva falha de forma fechada.

## Critérios de validação

- TypeScript, ESLint, unit tests, build e E2E verdes.
- Reconstrução integral das migrations atuais no Supabase local.
- pgTAP existente verifica isolamento de workspace/hub, idempotência, saldo insuficiente, reserva, liquidação, papel analyst, RLS e imutabilidade do ledger.
- Nenhuma migration remota, ativação de Auth ou deploy nesta etapa.

## Próximos passos

- Definir catálogo comercial de planos e preços depois de aprovação de produto.
- Integrar a concessão de créditos ao evento de billing verificado, com deduplicação e auditoria.
- Integrar reserva/liquidação ao pipeline de geração usando a chave de idempotência da operação e custo configurado no banco.
- Adicionar reconciliação periódica entre saldos e eventos do ledger.
