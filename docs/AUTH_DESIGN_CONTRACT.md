# Authentication UX — Design Contract

Status: approved implementation direction for the interactive prototype; backend integration is explicitly out of scope for this increment.

## Product surface and user job
- Surface: public account entry, registration, login, password recovery, email-confirmation preview and first-use onboarding.
- Audience: sellers and affiliates using one Luminar identity, with different product entitlements.
- Primary job: create or access one account, recover access safely, verify the email address and choose which hub to start with.
- Primary action: one clear action per screen. Avoid showing plan selection, marketplace connection or team setup during identity creation.

## Design direction
- Direction: restrained editorial SaaS, light and precise.
- Tone: confident, practical and calm; not playful, futuristic or promotional.
- Palette: white canvas, warm-neutral supporting panel, high-contrast ink, violet only for identity and primary actions; reuse existing Luminar tokens.
- Typography: system sans for UI and body; controlled scale contrast for the main statement and page title.
- Memorable detail: a compact three-step rail (Conta → E-mail → Ambiente) paired with a split workspace layout. It teaches the journey without adding a multi-step form.
- Avoid: gradient blobs, generic stock imagery, fake live states, extra cards nested inside cards and decorative animation.
- Responsive contract: desktop 1440×900 uses a calm two-column composition; mobile 390×844 collapses to one column with the task and primary action first and no horizontal scrolling.

## Reference observations
References are pattern evidence, not assets or visual templates.

1. [Linear — signup and onboarding flow](https://styleguide.fyi/flows): the captured December 7, 2026 flow breaks account entry, email confirmation and workspace setup into small decisions. Adopt the staged sequence and concise step copy; do not copy Linear's magic-link or workspace semantics.
2. [Stripe — getting started](https://support.stripe.com/questions/changes-to-some-user-onboarding-flows?locale=en-GB): describes account signup, email verification and then completion of the business profile. Adopt verification before product onboarding; Luminar does not need Stripe's KYC flow.
3. [Shopify — initial setup](https://help.shopify.com/en/manual/intro-to-shopify/initial-setup): separates account creation from the later store setup tasks. Adopt the principle of postponing workspace configuration until after identity creation.

## Flow decisions
- Registration uses name, email, password and password confirmation. Password requirements are explained next to the field.
- Login uses email and password; no OAuth, SSO or passkey option is shown until the provider, support and recovery requirements are explicitly chosen.
- Recovery response must not reveal whether an email is registered.
- Email confirmation is a distinct screen. It must not imply a message was actually sent in this prototype.
- First-use onboarding asks where the user wants to start: Seller, Affiliate or both. This is a starting preference, not a purchase or a grant of subscription entitlement.
- Hub choice must not create separate accounts or silently activate paid access.
- Any submit action in this prototype performs local validation only and clearly reports that no network request, account creation, session or email delivery occurred.

## Interaction and state contract

| State | Trigger | Visible feedback | Safe next action |
|---|---|---|---|
| Initial / empty | User opens a form | Empty, labelled fields; no fake prefilled identity | Enter the requested information |
| Client validation error | Missing or malformed fields; password mismatch; terms unchecked | Inline error associated with the exact field and aria-invalid | Correct the field and submit again |
| Prototype acknowledgement | Client-side valid submission | Explicit preview notice; no success claim about an account or email | Continue exploring the next screen |
| Loading | Not applicable | No async work exists in this prototype | Do not render a fake spinner |
| Server/network error | Not applicable | No network boundary exists in this increment | Add a real error state when the backend exists |
| Email delivered / verified | Not applicable | The confirmation route is labelled as a preview, not a real delivery or verification | Return to registration or inspect onboarding preview |
| Permission / entitlement | User chooses Seller, Affiliate or both | Explain that subscriptions and permissions remain independent | Confirm the preferred starting hub; do not unlock features |

## Accessibility and quality requirements
- Semantic main, header, footer, headings, forms, labels and buttons.
- Every input has a visible, programmatically associated label.
- Error text is linked using aria-describedby; invalid fields use aria-invalid.
- Native keyboard-operable inputs, buttons and links; visible focus indication.
- Password visibility controls have accessible names and do not submit the form.
- Touch targets remain comfortably usable; layout must work at 390 px width and desktop.
- No color-only status communication. Respect reduced motion; no animation is required for this flow.
- No passwords, tokens or email addresses are logged or persisted by the prototype.

## Acceptance criteria
- Routes exist for /register, /login, /forgot-password, /email-confirmation and /onboarding.
- Landing page makes login and registration easy to find.
- Registration validates required fields, email format, password length, password match and terms acceptance locally.
- Login and recovery clearly state that no request is sent.
- Onboarding supports all three starting preferences and clarifies that this does not grant a paid subscription.
- Playwright tests cover navigation, field validation, preview-only acknowledgement, hub choice and narrow viewport overflow.
- Browser screenshots are retained as CI artifacts for human visual review.
- No Supabase project, schema, provider, secret or production deployment is touched.
