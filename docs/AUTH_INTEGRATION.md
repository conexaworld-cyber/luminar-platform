# Supabase Auth — integração SSR da Luminar

### 2026-12-21 — Primeiro cadastro real confirmado (piloto)

- O titular completou cadastro, confirmação de e-mail, login e onboarding Afiliado na URL estável do preview. Consulta read-only do Supabase compartilhado mostrou 2 aceites correntes válidos, 1 perfil, 1 membership ativa owner, workspace pessoal pertencente ao titular e hub inicial affiliate. Não registrar e-mail ou IDs pessoais no Git. Fluxo padrão de confirmação funcionou para este titular; nenhum teste real de recuperação de senha nesta etapa. Piloto fechado; produção e gates comerciais preservados.
- Bloqueios do Garimpo: sem entitlement no workspace, conexão Shopee inexistente, políticas de quota de search/link inexistentes e RPC de enrollment ainda não instalada. Catálogo de planos permanece draft; não ativar assinatura/carteira/crédito. A credencial Shopee já está configurada na Vercel; não criar outra nem usar como fallback de comissões para terceiros. Propor autorização de entitlement temporário de teste, limites conservadores sem créditos e implantação revisada do onboarding individual. Verificar fingerprint do App ID via portal/servidor e provar chamada real antes de vincular; sem expor credenciais e sem transação de vínculo sem prova. Nenhuma mudança hospedada neste checkpoint.
- Head anterior `cb53c2f8c545821d1e539be7a0d1a1cc23fe4399`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50785583340) e [OpenDesign](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50785583345) aprovados; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50785583318) falhou, não declarar suite verde.

### 2026-12-21 — Piloto fechado autorizado: versões legais e Auth

- Responsável autorizou a ativação restrita; a versão privada v6 serviu de base para textos limitados ao piloto gratuito, individual, adulto, sem contratação ou geração comercial. Foram registradas duas novas versões `2026.12-pilot.1` no Supabase compartilhado conexa.IA (sem sobrescrever drafts ou aceitar em nome de usuário): Terms SHA-256 `c09c6c1df4cea1dd4307b19018cadf30f0d19fdf3b36fc899e2d434b0dc77d5f`; Privacy SHA-256 `a330f64f8e89f45b99d78edd6ffe9f0bfd2aca7e73da9edc55f4ca08d0ca94e3`. Verificação SQL: quatro hashes válidos, apenas duas versões correntes visíveis a anon. A aprovação do responsável vale apenas para piloto; não houve parecer jurídico, conferência documental externa ou aprovação comercial. A revisão de retenção, transferências/fornecedores e lançamento público permanece pendente. Não duplicar dados pessoais do controlador ou convite no Git.
- Configuração confirmada: Supabase Auth Email e Confirm email ligados, redirect do preview permitido, Site URL compartilhado preservado. Tentativas de salvar template condicional de confirmação não persistiram; modelo original mantido, sem alteração de SMTP, recuperação ou conta antiga. O callback PKCE com prova legal assinada continua obrigatório; fallback direto não oferece intersticial scanner-safe e precisa de teste humano.
- Vercel: URL/ chave publicável do Supabase compartilhado e Site URL estável confirmados/regravados exclusivamente na branch. `LUMINAR_AUTH_ENABLED=true` e `LUMINAR_LEGAL_CONSENT_READY=true` configuradas **somente na branch** integration/shopee-workspaces, com e-mail convidado server-only. Flags genéricas e de produção/desenvolvimento continuam false. Novo deploy necessário para incorporar env; confirmar READY, página legal e formulário real antes de convidar o usuário a cadastrar-se; não criar conta ou gravar aceite sem ação do titular.
- Código de restrição `b8c8cabb2815fcdafc0d395f255c8e89ed346b46`: [Quality](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50783804560) e [OpenDesign CLI](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50783804479) aprovados; [Database Tests](https://github.com/conexaworld-cyber/luminar-platform/actions/runs/50783804509) falhou na etapa de mídia/concurrency/queue; não declarar suite verde. Sem merge, migração de schema, nova credencial Shopee, ativação comercial ou cobrança.

### 2026-12-21 — Preparação do piloto de cadastro restrito

- Autorizado pelo responsável um piloto para um único e-mail. Configuração exclusivamente server-side, sem endereço pessoal no repositório. Preview exige branch de integração, URL estável exata, e-mail individual válido e todos os gates Auth/legal originais. Cadastro, login, recuperação, callback e cliente SSR recusam conta fora da lista; recuperação não revela existência. A origem estável preserva cookie PKCE. Produção e CI local não alterados.
- As flags Auth/legal continuam desligadas: os dois projetos hospedados ainda têm apenas versões legais `draft`, não vigentes. Não publicar minutas como se aprovadas, nem alterar configuração global do Supabase compartilhado. O piloto requer aprovação do texto limitado de teste, validação de versões/hash/registro, confirmação do redirect exato e templates compatíveis, seguida de ativação limitada à branch e teste pelo titular. Nenhuma conta ou e-mail criado nesta etapa. Nenhuma migração, cobrança, geração de link, merge ou liberação pública.

- Status: server-side Auth implementation added behind explicit default-off feature flags; live email delivery remains disabled pending dashboard configuration.
- Project: iyckoxyjjnsuaykcjzee.
- Date: 2026-12-16.

## Implemented in code

- Exact-pinned @supabase/ssr and @supabase/supabase-js with a committed npm lockfile.
- Server client is request-scoped and uses only the publishable key; no secret/service key is used in browser code.
- Next.js 16 src/proxy.ts refreshes cookie sessions with auth.getClaims() and propagates refresh cache headers.
- Auth callback exchanges the PKCE code with exchangeCodeForSession, checks the confirmed user with getUser(), and applies an internal redirect allowlist.
- Server actions implement sign-up, sign-in, privacy-preserving recovery, password update and onboarding provisioning.
- Onboarding invokes provision_personal_workspace; database identity comes from auth.uid(). The client cannot provide user_id, role or workspace_id.
- Signup/login/recovery stay in local preview mode unless LUMINAR_AUTH_ENABLED=true, LUMINAR_LEGAL_CONSENT_READY=true, and the public Supabase URL, publishable key and site URL are present.
- No SMTP request is made while the feature flags are off.
- Supabase signup confirmation and password-recovery emails now have branded HTML templates under `supabase/templates/`.
- Both templates route through `/auth/email-link`, a dynamic interstitial that validates the exact Supabase origin, verification endpoint, one-time token presence and the expected internal callback/destination before presenting a human-click action. Opening the page does not consume the token.
- The interstitial accepts only signup links bound to a signed legal-acceptance token or recovery links to `/update-password`; external origins and unexpected destinations fail closed.


## Required project settings before enabling real Auth

The new project exists, but the Auth provider, redirect configuration, templates and SMTP sender have not been activated or tested from the UI.

1. In Authentication → Providers → Email, confirm email/password sign-in is enabled and email confirmations are required.
2. In Authentication → URL Configuration, set the production Site URL only after a real app domain is available. Add exact Redirect URLs for local development (for example http://localhost:3000/auth/callback) and the approved application domain's /auth/callback. Avoid broad wildcard redirects.
3. Configure a custom SMTP sender and verify its sending domain before any real signup or recovery email tests. The default hosted sender is rate-limited/restricted and is not a production mail service.
4. Review the confirmation and recovery email templates for the PKCE callback route. Do not turn on auto-confirm to bypass the verification step.
5. Publish Terms of Use and Privacy Policy and implement persistent, versioned consent capture before enabling signup.
6. Add the public environment variables to the intended runtime: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and NEXT_PUBLIC_SITE_URL.
7. Set LUMINAR_LEGAL_CONSENT_READY=true only after the consent records and versions are implemented and tested.
8. Set LUMINAR_AUTH_ENABLED=true only after all previous items are complete and verified.

No production email, Auth provider setting, SMTP domain, runtime secret or Vercel deployment was changed in this increment. No live signup has been sent or tested.

## Security properties

- No user ID, role or workspace identifier is accepted by the provisioning action.
- Use getUser() for server actions that require a live Auth user; Proxy getClaims() is for JWT validation/session refresh.
- Auth callback accepts only a small list of internal destinations; open redirects are rejected.
- Recovery always returns the same public message to avoid account enumeration.
- Provider errors are not surfaced verbatim to the client.
- User metadata full_name is used only as profile display text, never for authorization.
- Both feature flags default to off. Missing environment configuration cannot create a user or send email.

## Still pending

- Configure Auth dashboard settings and custom SMTP.
- Complete Terms/Privacy versioning and persisted consent capture before enabling signups.
- Execute real signup/confirmation/login/recovery/password-update tests using a dedicated test mailbox after SMTP and redirects are configured.
- Seller/Affiliate server layouts are force-dynamic and call a server-only guard before rendering child routes. The guard validates the current user with `getUser()`, requires current legal acceptances and redirects expired sessions. The account shell receives only a display label through a client context provider.
- Sign-out uses `auth.signOut({ scope: "local" })`, ending only the current browser session. Preview mode still shows the public `Entrar` entry and never renders a fake sign-out action.
- Configure runtime environment values when the deployment target is approved; do not deploy automatically.


## Legal documents and proof of acknowledgement

The signup form now requires two separate actions: acceptance of the Terms of Use and acknowledgement of the Privacy Notice. The latter is not a blanket consent to all processing.

- The legal document catalogue stores the exact text, version, SHA-256 digest, document path and publication status.
- Only published/current versions are visible through the Data API.
- Signup fetches the two current documents, validates each digest and creates a short-lived HMAC proof tied to the normalized email plus exact document IDs/types/versions/hashes.
- After PKCE exchange and email confirmation, the callback verifies the HMAC and confirms the document versions are still current before writing the ledger.
- The HMAC token is valid for up to 24 hours; the PKCE authorization code remains one-time.
- Signup acceptance timestamp is derived from signed issued_at. Later re-acknowledgement uses a server-generated timestamp.
- The application ledger is append-only for application roles: authenticated can read their own rows, but cannot write; service_role can SELECT/INSERT and is used only by a server-only helper. No public RPC exists to forge a record.
- No IP, device fingerprint or extra tracking data is collected for this event.

Two internal drafts currently exist at docs/legal/TERMS_OF_USE_DRAFT.txt and docs/legal/PRIVACY_NOTICE_DRAFT.txt. Neither is published or current in Supabase. Their pages explicitly identify them as drafts. The absence of published/current documents blocks signup even if a runtime flag is mistakenly enabled.

The admin client requires a server-only SUPABASE_SECRET_KEY and the signer requires LEGAL_CONSENT_SIGNING_SECRET (32+ bytes). Neither key is committed to Git or configured in this repository. Both LUMINAR_AUTH_ENABLED and LUMINAR_LEGAL_CONSENT_READY remain false.
