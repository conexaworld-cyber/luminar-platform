# ADR-0004 — Provisionamento idempotente do workspace pessoal

- Status: database baseline implemented; Auth/SSR wiring implemented behind a default-off feature gate; production enablement pending email, redirect and legal-consent configuration.
- Date: 2026-12-16.
- Scope: first verified login and onboarding for an individual account.

## Context

A Luminar tem uma identidade única, mas os dados comerciais precisam de uma fronteira de tenant desde o início. Criar conta, criar workspace, adicionar owner e ativar assinatura são eventos diferentes. A preferência Seller/Afiliado também não pode ser confundida com autorização ou pagamento.

## Decision

1. Supabase Auth é a fonte de verdade para usuário, e-mail verificado, credenciais e sessão.
2. Após confirmação de e-mail e autenticação válida, o onboarding chama uma operação de provisionamento server-side.
3. A operação cria, na mesma transação:
   - profiles row associada a auth.uid();
   - um workspace personal;
   - uma workspace_members row com role owner e status active;
   - a preferência starting_hub (seller, affiliate ou both).
4. O cliente não fornece user_id, role, owner ou um workspace_id arbitrário. A função usa auth.uid() da sessão autenticada.
5. A função live é SECURITY INVOKER, concedida somente a authenticated e limitada por RLS.
6. Constraints no banco garantem um workspace pessoal por usuário e uma membership por par workspace/user. A operação é idempotente e retorna o workspace já existente se for repetida.
7. A primeira versão cria somente personal workspace. Workspaces team, convites e troca de owner ficam para uma fase posterior.
8. starting_hub é preferência de navegação; não cria subscription, entitlement, crédito ou acesso pago.
9. O código de Auth chama a função somente após getUser() confirmar um usuário com email_confirmed_at. A função SQL continua derivando a identidade de auth.uid().
10. A a interface de Auth permanece bloqueada por LUMINAR_AUTH_ENABLED=false e LUMINAR_LEGAL_CONSENT_READY=false até provedor de e-mail, Site URL, Redirect URLs, SMTP customizado e persistência de consentimento legal estarem prontos.

## Authorization and transaction boundary

- Validar sessão e e-mail confirmado no servidor antes do provisionamento.
- Em SSR/Proxy, validar JWT com getClaims(); operações sensíveis usam getUser().
- A operação SQL deriva o usuário de auth.uid(), aplica permissões mínimas e roda em transação única.
- Policies de INSERT permitem apenas um workspace personal criado pelo próprio usuário e uma membership owner associada a esse workspace.
- UPDATE de owner, role ou workspace ownership não é exposto ao browser.
- RLS não substitui entitlement check posterior para Seller/Afiliado.

## Consequences

- Contas que ainda não confirmaram e-mail não recebem workspace de negócio.
- Pode existir um usuário Auth verificado aguardando conclusão do onboarding; a operação é recuperável.
- O onboarding permanece curto: escolher Seller, Afiliado ou ambos.
- Checkout, planos e conexões de marketplace ficam fora deste passo.

## Required tests

- Primeira chamada cria profile, workspace e owner membership.
- Duas chamadas idênticas retornam o mesmo workspace sem duplicar linhas.
- Duas chamadas concorrentes não criam workspaces pessoais duplicados.
- Usuário A não consegue provisionar workspace para usuário B.
- Usuário não consegue definir role diferente de owner no fluxo pessoal.
- Preferência both não cria entitlement Seller nem Affiliate.
- Falha intermediária faz rollback da transação inteira.
