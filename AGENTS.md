# Luminar — Agent Instructions

## Design oficial — decisão do fundador (24/12/2026)

**Correção do fundador:** preservar integralmente a aparência, textos e controles dos anexos; não remover, renomear, bloquear visualmente ou redesenhar elementos. Interligar os anexos e adaptar somente contratos de backend existentes. Quando um backend não existir, manter a interação original e feedback explícito, sem simular ação real. Dados de demonstração somente no preview isolado e identificado, nunca em conta autenticada.

Os quatro anexos originais preservados em `docs/design-source/` e as mídias em `public/official/landing/` são a referência visual oficial e prevalecem sobre a direção anterior. Não inventar telas: conectar somente contratos reais a componentes presentes nos anexos; registrar interfaces ausentes em `docs/OFFICIAL_FRONTEND_MIGRATION.md` e aguardar seu design. Não remover backends nem confundir dados de demonstração com dados reais. A substituição deve ser validada em branch, sem promoção de produção sem autorização.

## Tooling de desenvolvimento — decisão do fundador (24/12/2026)

- ECC permanece como núcleo de engenharia, planejamento, segurança, testes e revisão. wshobson/agents complementa o ECC com especialistas de TypeScript, backend, PostgreSQL, testes, revisão e segurança. Carregar apenas o necessário; não duplicar trabalho nem substituir gates.
- PyModel Designer Skill substitui Open Design como ferramenta responsável por UI/UX, sistema visual, interação, acessibilidade e revisão visual. A identidade e os requisitos da Luminar continuam canônicos; briefs e playbook antigos preservam decisões de produto, não obrigam mais o uso do Open Design.
- Fontes versionadas, instalação, roteamento e limites: `docs/AGENT_TOOLING.md` e `scripts/setup-agent-tooling.sh`. Verificar disponibilidade real do runtime antes de declarar uso. Se MCP ou subagente não estiver disponível, ler a fonte fixada como referência e registrar a limitação.
- Não conceder acesso a produção, segredos, APIs pagas ou hooks externos por instalar ferramentas. Não instalar todos os plugins, não usar catálogo Niblet/Pensyve/Verified nem transmitir dados de usuários. Não alterar stack, runtime do produto ou gates de segurança. Merge/deploy continuam sujeitos à autorização expressa.

## Ordem de execução confirmada pelo fundador

Concluir as funcionalidades técnicas de Garimpo e Estúdio primeiro; deixar os documentos jurídicos e aprovação final de lançamento para a última etapa. Não retomar PR #26 antes disso, nem remover gates de produção para adiantar testes. Preservar a regra de não realizar chamadas pagas sem aprovação explícita.


## Prioridade de lançamento beta (22/12/2026)

A main incorpora as PRs 20, 22 e 23. Trabalhar a partir da main publicada em incrementos pequenos orientados a Garimpo Shopee e Estúdio, lançamento público inicial com divulgação restrita aos amigos e feedback privado. Leia `docs/BETA_SHOPEE_RELEASE_PLAN.md` e o checkpoint inicial de task.md antes de escolher tarefa. Não repetir incrementos aprovados sem defeito concreto ou requisito novo, nem tratar histórico antigo como tarefa atual. Prioridade: cadastro/login normal já existente, Garimpo utilizável, briefing, geração real somente com orçamento e gates aprovados. Não criar convites, códigos, allowlist de beta, aprovação manual ou restrição a testadores. Qualquer pessoa pode acessar e criar sua conta quando o fluxo público estiver validado; a divulgação inicial é escolha do fundador, fora do sistema. Não compartilhar atribuição, revelar dados de outras contas, inventar dados ou ativar serviços pagos. Autorização de conta, segurança e limites de plano continuam normais. Preservar segurança, ECC/wshobson e PyModel Designer Skill e aprovação expressa de merge, deploy, migrações e custo.


Read this file before making repository changes.

## Required design context

For UI/UX tasks read `DESIGN.md`, `docs/DESIGN_SYSTEM.md`, the relevant existing feature brief, and `docs/AGENT_TOOLING.md`. The existing Open Design brief and motion playbook are historical product/design references, not tooling requirements.

## PyModel Designer Skill execution

Follow the pinned Designer Skill contract: establish scope and baseline; use get_preflight_brief, load_project_context, dispatch_intent, and relevant get_reference when MCP is observed; otherwise consult the pinned skill and references directly. Preserve product behavior and existing brand. Use review_and_gate as supplemental static evidence, not a rendered pass; verify responsive screenshots, keyboard/accessibility, loading/empty/error states and relevant Playwright/quality checks. Record NOT_RUN/NOT_VERIFIED when evidence is absent. No external catalogue by default.

## Visual quality bar

- Establish an intentional art direction before selecting components.
- Avoid defaulting to the same centered headline + three equal cards + generic feature grid.
- Use visual hierarchy, distinctive typography, strong composition, imagery, contrast, negative space, and layered depth where they serve the content.
- Treat motion as a design capability: scroll-linked scenes, pinned storytelling, scrubbed media, restrained parallax, masked text, SVG drawing, progressive disclosure, layered transitions, and interactive depth are available techniques.
- Use only the techniques that make the page clearer, more expressive, or more memorable. Do not animate everything.
- Marketing pages may use expressive motion; operational Seller / Affiliate workspaces must remain fast, readable, and efficient.
- Never copy a reference's brand, subject, copy, palette, typography, layout, assets, or URLs unless the user explicitly requests that. When a reference is supplied for a specific technique, transfer only that requested technique.
- Preserve Luminar's independent brand decisions, product requirements, truthful data, accessibility, and security.

## Credit policy

Only Shopee Affiliate image and video generation may consume credits. All Seller actions, all other marketplaces in either hub and every other Shopee Affiliate action (including Garimpo, pagination and briefing) must work without a wallet, balance, price or reservation. Keep authorization, plan checks and rate limits independent. This supersedes earlier credit examples.

## Studio media contract

The user confirmed the video contract: exactly 8 seconds of output in vertical 9:16. Do not change to 10 seconds or publish provider guarantees before a real benchmark. Approved cloud path: Grok Imagine Video 1.5 Lite (economy default) and explicitly selected MiniMax H3 Max via fal. Start with 480p text-to-video only; no automatic paid fallback. ComfyUI with FLUX.1 Schnell and Wan2.2 TI2V 5B remains future research, not a dependency on the founder's PC. No paid POST until provider-side idempotency/lookup or audited reconciliation, cost approval, private artifact verification and release gates. No model downloads, GPU rental, inference with user data, merge or production release without the relevant authorization and prerequisites.

## Studio account independence (explicit user decision)

- No shared platform-wide or workspace-wide generation concurrency gate may require one account to wait for another account to finish. Each independently authorized account has its own credits, job status, dispatch and delivery path.
- A per-account provisional safety allowance can prevent an individual account from overusing its own allocation; it must not affect other accounts or be presented as an approved commercial quota. Ordinary processing/polling/delivery must not depend on a singleton recovery worker or a global FIFO. Durable incident recovery can be administrative, never a normal-path bottleneck.
- Target: at least 500 independent accounts requesting a generation at once without application-imposed cross-account wait. Distinguish simultaneous outstanding DB admissions from real provider acceptance, latency and completion. Provider quotas, infrastructure capacity, cost approval and load benchmarks remain mandatory before guaranteeing production SLA. No paid POST or GPU rental to test this without authorization.

## Engineering guardrails

- Preserve the project's existing stack and dependencies. Check before importing or adding a new library.
- Prefer transform / opacity for motion. Avoid per-scroll React state updates and clean up all listeners, observers, timers, animation instances, and media callbacks.
- Respect `prefers-reduced-motion`, keyboard, touch, responsive layouts, and no-JavaScript / failed-media fallbacks.
- Do not hijack native scroll or block access to essential content behind an animation.
- Never fabricate metrics or animate invented numbers.
- Run focused tests and the repository's required quality checks for changed code. Report what was actually run; do not claim visual validation without reviewing screenshots or browser output.
- Do not merge or deploy without explicit user authorization.


## Economical workflow (default)

- Start each module or fresh conversation with these instructions and the latest checkpoint in task.md. Confirm the branch, PR and head once. Reuse verified results for unchanged work unless a dependency, regression, risk or user request warrants another check.
- Read only relevant files and sections. Consult docs/PROJECT_BRIEF.md for architecture and security, docs/DEVELOPMENT_STATUS.md for missing evidence, docs/ROADMAP.md for milestones and the applicable briefs and ADRs. Keep mandatory design, database and security checks.
- Prefer connectors over browser sessions. Query only needed fields, avoid duplicate calls and poll only pending jobs with increasing intervals. Use GitHub Actions for CI. Check summaries by SHA and open only relevant failed steps. Preserve required tests and pre-merge checks.
- Use ECC plus relevant wshobson skills/agents for engineering, and PyModel Designer Skill for visual work. Report unavailable tools accurately. Validate in preview first. Keep production and merge subject to explicit approval.
- Keep updates brief in Brazilian Portuguese. Report changes, test results, preview link, blockers and next action. At module boundaries refresh the checkpoint in place so a fresh chat can resume without replaying history. Update AGENTS.md when durable rules change.

If documents disagree, use this precedence:
- Current verified repository state and latest CI evidence.
- The latest dated Current operational snapshot in docs/DEVELOPMENT_STATUS.md.
- task.md for the immediate next action.
- Architecture/ADRs for stable decisions.
- Older dated entries as history only.

## Integration branch

See task.md for the combined branch. The following snapshot describes the source PR only.

## Previous branch context (2026-12-19)

- Active work is PR #22, branch feat/premium-home-experience; it is open and must not be merged without explicit authorization.
- Documented head: dc2ac0768f1d301d00ca3a1113712ab2d07eb256.
- Quality run #50567711210 and Database Tests run #50567711174 passed on that head.
- The next task is authenticated end-to-end Seller CRUD validation against the isolated local Supabase stack. Do not point tests at the hosted Supabase project.
- Do not assume that hosted Supabase Auth, legal consent, Shopee Affiliate API release gate, other marketplace connectors, billing, credits or AI content generation are live.
- Never expose or copy App IDs, secrets, access tokens, service-role keys or other credentials into source, logs, docs or browser code.

## Database and authenticated CRUD rules

- Read docs/DATABASE_TESTING.md, docs/SUPABASE_IMPLEMENTATION_GUARDRAILS.md, docs/IDENTITY_AND_ACCESS.md, docs/RLS_POLICY_MATRIX.md, the Seller feature plan and ADR-0009 before database changes.
- Local Supabase only for the next authenticated CRUD test increment. Verify the CLI project context and local URL before running commands. Do not use --linked, --project-ref, --remote, hosted DB credentials or production secrets.
- Keep local test users, legal acceptances, memberships and entitlements synthetic and disposable. Use transaction rollback or isolated local reset.
- Test list/read/create/update/archive for an authorized confirmed user with current legal acceptances and active Seller entitlement.
- Include negative cases: unauthenticated, unconfirmed, no legal acceptance, missing/suspended membership, analyst role, suspended/missing Seller entitlement, cross-workspace product ID, malformed input, duplicate SKU and attempted workspace spoofing.
- Membership + entitlement + legal checks must be enforced inside the same database transaction as privileged writes. A workspace cookie or client-supplied workspace ID is a selector only, never an authorization credential.
- Browser reads must use the authenticated session and RLS. Do not use service_role for normal user CRUD.
- Archive is a status change; do not hard-delete canonical product history.
- Do not enable hosted Auth flags or apply branch-only migrations remotely as part of local tests.

## Documentation maintenance

At the end of each substantial increment, update task.md, README.md and docs/DEVELOPMENT_STATUS.md. Update the relevant brief/ADR and docs/ROADMAP.md when scope or milestone status changes. Keep the first section of status docs current; do not let historical notes masquerade as current facts. Record exact commit SHA, CI run links, pass/fail state, PR state, and remote-change/deploy status.
