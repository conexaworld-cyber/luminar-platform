# Plano ECC — Carteira e ledger de créditos

## Descoberta

A Luminar precisa separar créditos de Seller e Afiliado por workspace. Um saldo único permitiria que consumo em um hub reduzisse a capacidade do outro; valores decimais ainda criariam inconsistência de arredondamento. A carteira passa a usar unidades inteiras, com saldos disponíveis e reservados.

## Arquitetura implementada no branch

- `hub_credit_wallets`: uma carteira por workspace + hub, separando disponível e reservado.
- `credit_reservations`: ciclo de vida de uma reserva criada antes da operação cobrada.
- `usage_ledger`: append-only com eventos grant/reserve/capture/release, deltas, saldos resultantes e idempotência.
- Concessões vêm de backend confiável, com entitlement efetivo e idempotência.
- Reserva exige membership ativa, entitlement do hub e papel diferente de analyst. O banco bloqueia a carteira e grava saldo + reservation + ledger atomicamente.
- Liquidação captura apenas custo efetivo e devolve excedente; falha libera toda a reserva.
- Reserva existente pode ser concluída após expiração/suspensão do entitlement, evitando saldo preso.
- Browser roles não possuem acesso direto às tabelas. Saldos são consultados por RPC de leitura com checagem de membership.
- Ledger não admite UPDATE, DELETE ou TRUNCATE.

## Valores comerciais não definidos

Nenhum plano, preço, cota, saldo inicial, custo de geração ou provedor de billing foi presumido. O catálogo comercial e a política de concessão serão definidos antes de habilitar cobrança real.

## Critérios de validação

- TypeScript, ESLint, testes unitários, build e E2E verdes.
- Reconstrução integral do Supabase local a partir das migrations.
- pgTAP para grants/RLS, isolamento de workspace/hub, idempotência, saldo insuficiente, reserva, captura parcial, release, papel analyst e imutabilidade do ledger.
- Nenhuma migration remota, ativação de Auth ou deploy nesta etapa.

## Próximos passos

- Definir catálogo comercial de planos e regras de crédito.
- Integrar a concessão idempotente ao evento de billing verificado quando provedor e política de cobrança forem aprovados.
- Integrar a reserva/liquidação ao pipeline de geração com custo calculado pelo backend e chave de idempotência por operação.
- Adicionar reconciliação periódica entre saldo da carteira e soma dos eventos do ledger.


## Endurecimento de idempotência

- A repetição de uma chave retorna a reserva original apenas enquanto ela estiver pendente.
- Uma chave associada a reserva já capturada ou liberada é rejeitada para impedir que a repetição inicie uma segunda operação sem nova reserva.
- O contrato TypeScript e o limite SQL usam o mesmo máximo de 169 caracteres.


## Custo confiável e liquidação por worker

- `hub_operation_credit_costs` é mantida somente pelo backend confiável e começa vazia.
- A RPC de reserva aceita hub, operation_key, idempotency_key e quantidade, nunca valor de créditos do cliente.
- PostgreSQL consulta o preço sob `FOR SHARE`, calcula `credits_per_unit × quantity` e faz a reserva atomicamente.
- Operação sem custo efetivo configurado é negada.
- Captura do consumo efetivo e liberação ficam restritas ao `service_role`; não há RPC de liquidação para usuários autenticados.
- O pipeline de geração ainda precisará chamar essa função como worker após receber resultado/custo confiável.
