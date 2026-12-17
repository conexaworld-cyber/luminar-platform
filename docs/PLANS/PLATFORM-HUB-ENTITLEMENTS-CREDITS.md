# Plano técnico — Entitlements e créditos por hub

- Status: schema, preços versionados por ação e RPCs de reserva/liquidação implementados em migrations locais; não aplicados remotamente.
- Data: 2026-12-17.

## Objetivo
Separar acesso comercial aos hubs Seller e Afiliado da preferência de navegação profiles.starting_hub. Cada workspace possui entitlement e carteira independentes por hub.

## Modelo
- workspace_hub_entitlements: status, plano e vigência por workspace/hub. Nenhuma linha é criada automaticamente.
- workspace_hub_credit_accounts: saldo e saldo reservado. Nenhum crédito inicial é concedido.
- workspace_hub_credit_reservations: reserva positiva, chave idempotente, autor e estado.
- workspace_hub_credit_ledger: trilha append-only de concessões, ajustes, reservas, capturas e liberações.
- reserve_hub_action_credits: resolve o custo no catálogo de preços controlado pelo servidor e delega a reserva transacional; o cliente não informa quantidade de créditos. Exige conta confirmada, membership ativa com permissão operacional, aceites legais atuais, entitlement ativo e saldo disponível.
- reserve_hub_credits: primitiva interna sem EXECUTE para clientes; não aceita mais chamadas diretas de authenticated.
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
4. [x] Implementar reserva server-side antes da operação, captura após sucesso e liberação após falha do provedor na busca Shopee.
5. Definir e implementar rate limits por workspace, usuário e provedor.
6. Integrar painel de consumo e histórico à UX.
7. Testar concorrência com transações paralelas reais no banco local.

Nenhum preço, plano, saldo inicial ou direito de hub é definido por esta migration. Nenhuma migration remota ou ativação comercial foi realizada.


## Atualização — 2026-12-17

- Catálogo de preços versionado por hub/ação implementado; nenhum preço ativo é criado pela migration.
- Reserva server-side por ação conectada à Server Action do Garimpo Shopee; a quantidade nunca vem do cliente.
- Captura ocorre após resposta bem-sucedida do provedor; falha do provedor solicita liberação. Falha na captura deixa reserva pendente para reconciliação, evitando liberar uma operação já executada.
- Gate de busca continua fechado por padrão; ausência de preço ativo, entitlement ou saldo bloqueia a operação.
- Rate limiting, políticas comerciais, conciliação automatizada e UI de carteira permanecem pendentes.
- Validação local: 229 testes PostgreSQL/pgTAP passaram na última execução; Quality também passou após a integração da reserva na Server Action.
