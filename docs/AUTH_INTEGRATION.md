# Supabase Auth — integração SSR da Luminar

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
- Verify sign-out/session expiry behavior and add authenticated navigation/account entry.
- Configure runtime environment values when the deployment target is approved; do not deploy automatically.
