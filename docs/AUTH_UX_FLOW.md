# Account and Authentication UX Flow

Status: interactive frontend preview implemented; authentication/backend integration remains out of scope for this increment.

## Product principle

One login opens one Luminar account. Seller and Affiliate remain independent environments inside that account. The interface must not ask users to create separate accounts for each hub.

## Primary journey

1. Visitor opens registration and enters name, email and password, accepting the applicable terms/privacy notices.
2. Supabase Auth creates an unverified account and sends the confirmation email.
3. A confirmation page explains that an email was requested, offers resend with cooldown and never exposes raw provider errors.
4. The user opens the one-time verification link. A server route validates the PKCE/OTP transaction, exchanges it for a cookie-backed session and removes the token parameters from the next redirect.
5. The user enters onboarding with a validated server-side session and a confirmed email.
6. The onboarding preference is Seller, Affiliate or both. It is a navigation preference only.
7. A single idempotent server/database transaction creates the profile, one personal workspace and the user's owner membership.
8. The user enters the selected hub. Paid features remain gated until the corresponding hub entitlement is confirmed by the backend.
9. When both hubs are entitled, the user can switch between them without signing out.

## Workspace provisioning

- Provision only after email confirmation and a validated server session.
- Derive the user ID from auth.uid(); never accept a user_id or owner ID from the browser.
- Create profile, personal workspace and owner membership atomically.
- Enforce one personal workspace per user with a unique constraint and make provisioning idempotent.
- A failed onboarding call can be retried without duplicate profile/workspace/membership rows.
- Choosing both does not create two accounts, two personal workspaces, subscriptions or entitlements.
- See docs/ADR-0004-PERSONAL-WORKSPACE-PROVISIONING.md.

## Login and recovery

- Login: email + password, with invalid-credential and unverified-email states.
- Forgot password: request a recovery email without revealing whether an account exists.
- Recovery: validate the one-time recovery session, set a new password, confirm success, then require or safely continue a fresh sign-in.
- Expired or reused links: explain the issue and offer a safe way to request a new link.
- Sign out: revoke the server session and return to a public page.
- Session expiry: preserve the intended destination only when it is a safe internal path, then redirect through authentication.

## Hub access states

Each hub is evaluated independently:
- not_subscribed: show a concise overview and plan entry point.
- trialing / active: allow entitled features.
- past_due: follow the documented grace/restriction policy; do not silently erase data.
- canceled / expired: retain data according to retention policy and explain how to reactivate.
- incomplete: explain that checkout or payment confirmation is unfinished.

The UI uses server-confirmed entitlement state. Never infer access from a hidden menu, local storage, a JWT user-editable metadata claim or a client-side plan label.

## Visual hierarchy

- Public navigation: Luminar logo, concise sign-in and create-account actions.
- Auth screens: one focused form per screen, minimal distractions, visible labels, keyboard support and clear error copy.
- Onboarding: one decision at a time. Do not show a large configuration questionnaire.
- Hub switcher: contextual and compact, with the current hub clearly identified.
- Subscription details and advanced account settings live deeper in account settings, not in the primary navigation.

## Required states to design and test

- Loading and submission-in-progress, with no duplicate submission.
- Email requested, verification success, verification expired and resend cooldown.
- Invalid credentials, unverified email, rate limiting and generic recovery response.
- Password policy feedback and mismatch.
- No workspace / workspace provisioning pending / provisioning failure / idempotent retry.
- Seller only, Affiliate only, both hubs and neither hub entitled.
- Session expired, sign-out and access denied.
- Mobile viewport, keyboard navigation, focus visibility and reduced motion.

## Privacy and security copy

- Never reveal whether an email is registered in password-recovery responses.
- Do not preserve one-time tokens in URLs after server exchange.
- Never display raw provider errors, stack traces, tokens or session data.
- Validate internal redirect destinations; reject open redirects.
- Explain why a permission is needed before marketplace authorization.
- Clearly distinguish Luminar account login from connecting an external marketplace account.

## Open Design review checklist

- Is the next action obvious without reading a manual?
- Does each screen have one primary action?
- Are advanced options progressive rather than permanently visible?
- Are loading, empty, error and success states designed?
- Is the mobile experience as complete as desktop?
- Does the design avoid implying a marketplace is connected before server confirmation?

## Implemented preview routes

- /register — local validation for name, email, password, confirmation and terms.
- /login — local required-field validation only.
- /forgot-password — local e-mail validation and privacy-safe response copy.
- /email-confirmation — explicit preview state; no e-mail is sent.
- /onboarding — choose Seller, Affiliate or both; no workspace or subscription is created.

Every form and status message is local to the browser. No credentials are sent, stored or logged. These routes must not be described as working authentication until a Supabase-backed implementation and its security tests are complete.

## Related decisions

- docs/DATA_MODEL.md
- docs/ADR-0004-PERSONAL-WORKSPACE-PROVISIONING.md
- docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md
