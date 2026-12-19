# Luminar — Agent Instructions

Read this file before making repository changes.

## Required design context

For any website, landing-page, page-layout, component-visual, or interaction-design task, read these documents before implementation:

1. `DESIGN.md` (project context used by Open Design prototypes)
2. `docs/DESIGN_SYSTEM.md`
2. `docs/OPEN_DESIGN_BRIEF.md`
3. `docs/OPEN_DESIGN_MOTION_PLAYBOOK.md`
4. The feature-specific Open Design brief, when one exists.

The Motion Playbook is a reusable capability guide, not a mandatory theme. It exists to prevent generic template output and to give the design agent access to higher-craft web composition and motion patterns.

## Open Design execution

When working through Open Design, check which official skills are actually available in the active workspace and use the relevant ones:

- `gsap-scrolltrigger` for pinned / sticky sections, scroll scrubbing, and scroll-driven timelines.
- `animate` for purposeful UI animation, transitions, and reduced-motion handling.
- `emilkowalski-motion` for final micro-interaction polish.
- `motion-design` for story beats, motion-led page sections, and visual continuity.
- `web-design-guidelines` for the quality review.

Do not claim a skill was used unless the active agent runtime confirms it. If a skill is unavailable, follow `docs/OPEN_DESIGN_MOTION_PLAYBOOK.md` directly. Do not silently assume a library or plugin is installed.

## Visual quality bar

- Establish an intentional art direction before selecting components.
- Avoid defaulting to the same centered headline + three equal cards + generic feature grid.
- Use visual hierarchy, distinctive typography, strong composition, imagery, contrast, negative space, and layered depth where they serve the content.
- Treat motion as a design capability: scroll-linked scenes, pinned storytelling, scrubbed media, restrained parallax, masked text, SVG drawing, progressive disclosure, layered transitions, and interactive depth are available techniques.
- Use only the techniques that make the page clearer, more expressive, or more memorable. Do not animate everything.
- Marketing pages may use expressive motion; operational Seller / Affiliate workspaces must remain fast, readable, and efficient.
- Never copy a reference's brand, subject, copy, palette, typography, layout, assets, or URLs unless the user explicitly requests that. When a reference is supplied for a specific technique, transfer only that requested technique.
- Preserve Luminar's independent brand decisions, product requirements, truthful data, accessibility, and security.

## Engineering guardrails

- Preserve the project's existing stack and dependencies. Check before importing or adding a new library.
- Prefer transform / opacity for motion. Avoid per-scroll React state updates and clean up all listeners, observers, timers, animation instances, and media callbacks.
- Respect `prefers-reduced-motion`, keyboard, touch, responsive layouts, and no-JavaScript / failed-media fallbacks.
- Do not hijack native scroll or block access to essential content behind an animation.
- Never fabricate metrics or animate invented numbers.
- Run focused tests and the repository's required quality checks for changed code. Report what was actually run; do not claim visual validation without reviewing screenshots or browser output.
- Do not merge or deploy without explicit user authorization.
