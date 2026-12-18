# Plano técnico — Entitlements, créditos e limites por hub

- Status: schema, preços versionados por ação, reservas/liquidações e rate limiting server-side implementados em migrations locais; não aplicados remotamente.
- Data: 2026-12-17.

## Objetivo
Separar acesso comercial aos hubs Seller e Afiliado da preferência de navegação profiles.starting_hub. Cada workspace possui entitlement, carteira e limites de uso independentes por hub.

## Modelo
- workspace_hub_entitlements: status, plano e vigência por workspace/hub. Nenhuma linha é criada automaticamente.
- workspace_hub_credit_accounts: saldo e saldo reservado. Nenhum crédito inicial é concedido.
- workspace_hub_credit_reservations: reserva positiva, chave idempotente, autor e estado.
- workspace_hub_credit_ledger: trilha append-only de concessões, ajustes, reservas, capturas e liberações.
- workspace_hub_action_prices: preços versionados e controlados pelo servidor por hub/ação; nenhum preço ativo é semeado.
- workspace_hub_action_rate_policies: limites versionados controlados pelo servidor por hub/ação; nenhuma política ativa é semeada.
- workspace_hub_action_rate_buckets: contadores atômicos em janela fixa, isolados por workspace, usuário e ação.
- workspace_hub_action_rate_attempts: idempotência das requisições aceitas; requisições negadas não consomem nem retêm slots.
- consume_hub_action_rate_limit: valida conta confirmada e membership ativa, resolve política vigente no banco e consome atomicamente um slot. Ausência de política vigente falha fechada.
- reserve_hub_action_credits: resolve o custo no catálogo de preços controlado pelo servidor e delega a reserva transacional; o cliente não informa quantidade de créditos. Exige conta confirmada, membership ativa com permissão operacional, aceites legais atuais, entitlement ativo e saldo disponível.
- reserve_hub_credits: primitiva interna sem EXECUTE para clientes; não aceita mais chamadas diretas de authenticated.
- settle_hub_credit_reservation: captura ou libera reserva atomicamente; repetir a mesma liquidação é idempotente.

## Segurança
- RLS habilitado nas tabelas de billing e rate limiting.
- Membros ativos consultam apenas dados financeiros do próprio workspace.
- Clientes autenticados não escrevem diretamente em entitlement, saldo, reserva, ledger, políticas ou contadores.
- Grants e ajustes dependem do backend privilegiado; ledger não permite UPDATE/DELETE nem para service_role.
- starting_hub continua sendo preferência de navegação, nunca autorização.
- A Server Action consome limite antes de reservar créditos e chamar a Shopee.
- Gate de busca Shopee permanece fechado por padrão.

## Decisões antes de ativar cobrança e tráfego
1. Definir planos e entitlement de cada hub.
2. Definir unidade de crédito, renovação, expiração, concessões, estornos e suporte.
3. Definir custo de cada ação e comportamento em falha do provedor.
4. [x] Implementar reserva server-side antes da operação, captura após sucesso e liberação após falha do provedor na busca Shopee.
5. [x] Implementar rate limit atômico por workspace, usuário e ação, com janela fixa e chave idempotente.
6. Integrar painel de consumo e histórico à UX.
7. Testar concorrência com transações paralelas reais no banco local.
8. Confirmar o schema e o contrato da API no portal oficial autenticado da Shopee.

Nenhum preço, política ativa, plano, saldo inicial ou direito de hub é definido por estas migrations. Nenhuma migration remota ou ativação comercial foi realizada.

## Validação
- O teste pgTAP cobre fail-closed sem política, limite máximo, idempotência e ausência de escrita direta nas tabelas.
- As requisições excedentes são recusadas sem aumentar o contador; apenas slots aceitos deixam registro idempotente.
- A Server Action não chama o provedor se o rate limit ou a reserva falhar.
