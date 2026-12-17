# Plano técnico — Entitlements e créditos por hub

- Status: schema e RPCs de reserva/liquidação preparados em migration local; não aplicados remotamente.
- Data: 2026-12-17.

## Objetivo
Separar acesso comercial aos hubs Seller e Afiliado da preferência de navegação profiles.starting_hub. Cada workspace possui entitlement e carteira independentes por hub.

## Modelo
- workspace_hub_entitlements: status, plano e vigência por workspace/hub. Nenhuma linha é criada automaticamente.
- workspace_hub_credit_accounts: saldo e saldo reservado. Nenhum crédito inicial é concedido.
- workspace_hub_credit_reservations: reserva positiva, chave idempotente, autor e estado.
- workspace_hub_credit_ledger: trilha append-only de concessões, ajustes, reservas, capturas e liberações.
- reserve_hub_credits: RPC transacional; exige conta confirmada, membership ativa com permissão operacional, aceites legais atuais, entitlement ativo e saldo disponível.
- settle_hub_credit_reservation: captura ou libera reserva atomicamente; repetir a mesma liquidação é idempotente.

## Segurança
- RLS habilitado nas quatro tabelas.
- Membros ativos consultam apenas dados financeiros do próprio workspace.
- Clientes autenticados não escrevem diretamente em entitlement, saldo, reserva ou ledger.
- Grants e ajustes dependem do backend privilegiado; ledger não permite UPDATE/DELETE nem para service_role.
- starting_hub continua sendo preferência de navegação, nunca autorização.
- Release gate de busca Shopee permanece fechado.

## Decisões antes de ativar cobrança
1. Definir planos e entitlement de cada hub.
2. Definir unidade de crédito, renovação, expiração, concessões, estornos e suporte.
3. Definir custo de cada ação e comportamento em falha do provedor.
4. Implementar endpoint server-only que leia tabela de preços versionada, reserve antes da operação e capture/libere conforme resultado.
5. Definir rate limits por workspace, usuário e provedor.
6. Integrar painel de consumo e histórico à UX.
7. Testar concorrência com transações paralelas reais no banco local.

Nenhum preço, plano, saldo inicial ou direito de hub é definido por esta migration. Nenhuma migration remota ou ativação comercial foi realizada.
