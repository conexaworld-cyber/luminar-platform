# Account and Authentication UX Flow

Status: Supabase SSR/Auth server actions, PKCE callback and protected onboarding code are implemented. The recovery interstitial/POST route is technically validated by automated tests and a production smoke test with a synthetic TokenHash. Live Auth remains disabled until legal documents are completed, approved and published.

## Product principle

One login opens one Luminar account. Seller and Affiliate remain independent environments inside that account. The interface must not ask users to create separate accounts for each hub.

## Primary journey

1. Visitor opens registration and enters name, email and password, accepting the applicable Terms of Use and Privacy Policy.
2. When both Auth feature flags are enabled, the server action validates the input and calls Supabase Auth. The user remains unverified while confirmation is required.
3. Supabase redirects to /auth/callback with a PKCE code. The server exchanges the code for a cookie-backed session, checks the user through getUser() and accepts only allowlisted internal destinations.
4. The user enters /onboarding with a verified server-side session.
5. Onboarding validates Seller, Affiliate or both and calls provision_personal_workspace. The database derives identity from auth.uid(); the client cannot select user_id, role or workspace_id.
6. The user enters the selected hub. Paid features remain gated until the backend confirms the appropriate hub entitlement.
7. Password recovery uses a privacy-preserving response, a PKCE callback and a protected /update-password route.

## Session architecture

- Browser/server responsibilities are separated; the server client is request-scoped and reads/writes cookies.
- Next.js 16 uses src/proxy.ts. The Proxy calls auth.getClaims() to validate/refresh JWT claims and forwards cache headers returned during refresh.
- Sensitive server actions call auth.getUser() to validate the live user.
- The public client uses only NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Secret/service role keys are not used by the browser or first-release auth actions.
- Callback redirects are allowlisted to known internal destinations. Arbitrary external URLs are rejected.
- Starting hub is a navigation preference, never an entitlement or subscription.

## Feature gates

Both LUMINAR_AUTH_ENABLED and LUMINAR_LEGAL_CONSENT_READY default to false. The code stays in preview mode until:
- email/password provider and email confirmations are enabled;
- Site URL and exact Redirect URLs are configured;
- custom SMTP sender/domain is verified;
- Terms/Privacy documents are published and acceptance is persistently recorded with document versions;
- local and hosted end-to-end auth tests pass.

The presence of Supabase URL/key alone never enables signup, login or email requests. No real email has been sent in this increment.

## Implemented routes and actions

- /register — client validation plus gated server action.
- /login — gated email/password sign-in and profile-based internal routing.
- /forgot-password — generic response; does not reveal whether an account exists.
- /email-confirmation — preview/request/expired states.
- /auth/callback — PKCE exchange, confirmed-user check and redirect allowlist.
- `/auth/email-link` — scanner-safe interstitial; validates that the one-time URL belongs to this Supabase project and returns only to the expected signup or recovery callback. The token is consumed only after the person clicks.

- /onboarding — verified-session guard when Auth is enabled; calls idempotent workspace provisioning.
- /update-password — recovery-session guard and password update action.

## Still pending

- Persisted, versioned Terms/Privacy acceptance before enabling signup.
- Supabase dashboard URL/redirect configuration and custom SMTP.
- Recovery route/interstitial validation is complete with synthetic TokenHash and delivered Resend messages; no real one-time token was consumed and no account password was changed in that test. Public Auth still requires real signup, confirmation and login E2E after legal publication.
- Signed-in account entry and local-session sign-out in the shared Seller/Affiliate shell.
- Dynamic hub-route guard that revalidates the user, expires unconfirmed sessions and sends accounts with stale/missing legal acknowledgements to `/legal/review`.
- Team workspace access and hub entitlement checks in the actual product routes.

## Privacy and security copy

- Recovery never reveals whether the email is registered.
- One-time tokens are exchanged server-side and callback destinations are restricted.
- Provider errors, stack traces, tokens and session data are not rendered.
- User ID, workspace ID, role and ownership are not accepted from the browser.
- User metadata full_name is display text only, never an authorization claim.
- Do not enable feature flags until SMTP, redirect and consent gates are complete.


## Legal acknowledgements

Registration has two separate controls:
- Accept the Terms of Use.
- Acknowledge having read the Privacy Notice.

Each control links to its own document route. The server requires one published/current version of each type and verifies the exact text hash. A short-lived HMAC proof ties the normalized email to those precise versions. After email confirmation, the PKCE callback verifies the proof and confirms that the versions are still current before recording the two distinct events.

If a document changes between signup and confirmation, the callback does not record the outdated version and does not provision a workspace. The user must review the current text and restart the signup flow.

The Privacy Notice acknowledgement is not a blanket consent. Optional processing consents must be separate, purpose-specific and revocable where required.

## Legal document routes

- /legal/terms — current published document or explicit non-current draft state.
- /legal/privacy — current published notice or explicit non-current draft state.
- /legal/review — authenticated review of newly current versions.

Current database records are drafts only. Real signup remains blocked.
