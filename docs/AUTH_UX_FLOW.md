# Account and Authentication UX Flow

Status: interactive frontend preview implemented; authentication/backend integration remains out of scope for this increment.

## Product principle
One login opens one Luminar account. Seller and Affiliate remain independent environments inside that account. The interface should not ask users to create separate accounts for each hub.

## Primary journey
1. Visitor chooses to create an account.
2. User enters name, email and password and accepts the applicable terms/privacy notices.
3. Luminar sends an email verification link.
4. A clear confirmation page explains that the email was sent and offers resend with cooldown.
5. After verification, the user signs in (or continues if a valid session exists).
6. First-time onboarding creates a personal workspace and asks which environment the user wants to start with: Seller, Affiliate or both.
7. The user enters the selected hub. The other hub remains visible as an available area, but its paid features stay gated until entitled.
8. When both hubs are entitled, the user can switch between them without signing out.

## Login and recovery
- Login: email + password, with clear invalid-credential and unverified-email states.
- Forgot password: request a recovery email without revealing whether an account exists.
- Recovery: validate the recovery session, set a new password, confirm success, then require or safely continue a fresh sign-in.
- Expired or reused links: explain the issue and offer a safe way to request a new link.
- Sign out: invalidate the local session and return to a public page.
- Session expiry: preserve the user's intended destination where safe, then redirect through authentication.

## Hub access states
Each hub is evaluated independently:
- not_subscribed: show a concise overview and plan entry point.
- trialing / active: allow entitled features.
- past_due: follow the documented grace/restriction policy; do not silently erase data.
- canceled / expired: retain data according to retention policy and explain how to reactivate.
- incomplete: explain that checkout or payment confirmation is unfinished.

The UI must use server-confirmed entitlement state. Never infer access from a hidden menu, local storage or client-side plan label.

## Visual hierarchy
- Public navigation: Luminar logo, concise sign-in and create-account actions.
- Auth screens: one focused form per screen, minimal distractions, visible labels, keyboard support and clear error copy.
- Onboarding: one decision at a time. Do not show a large configuration questionnaire.
- Hub switcher: contextual and compact, with the current hub clearly identified.
- Subscription details and advanced account settings live deeper in account settings, not in the primary navigation.

## Required states to design and test
- Loading and submission-in-progress.
- Email sent, verification success, verification expired and resend cooldown.
- Invalid credentials, rate limiting and generic recovery response.
- Password policy feedback and mismatch.
- No workspace / workspace provisioning pending / provisioning failure.
- Seller only, Affiliate only, both hubs and neither hub entitled.
- Session expired and access denied.
- Mobile viewport, keyboard navigation, focus visibility and reduced motion.

## Privacy and security copy
- Never reveal whether an email is registered in password-recovery responses.
- Do not put tokens, passwords or personal data in URLs beyond provider-required one-time verification links.
- Never display raw provider errors or stack traces.
- Explain why a permission is needed before marketplace authorization.
- Clearly distinguish account login from connecting a marketplace account.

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
