# Luminar — Design Context

**Decisão oficial de 24/12/2026:** os HTML em `docs/design-source/` são canônicos. Figtree, grafite #121417, prata #D9DCE1 e laranja #FF5A1F substituem a identidade provisória. Para escopo, mapeamento e lacunas, consulte `docs/OFFICIAL_FRONTEND_MIGRATION.md`. Não criar novas telas sem design fornecido. As diretrizes abaixo são históricas quando divergem dos anexos.

This file is the project-level visual context for PyModel Designer Skill and coding agents. Read it together with docs/DESIGN_SYSTEM.md, docs/OPEN_DESIGN_BRIEF.md, and docs/OPEN_DESIGN_MOTION_PLAYBOOK.md.

## Brand and product character

Luminar is a commercial intelligence and productivity platform for marketplace sellers and affiliates. It should feel intelligent, precise, confident, contemporary, and premium. The product is operationally simple, but its visual presentation must have craft and a recognizable point of view.

The design should be authored for Luminar's actual users, content, and product tasks. Do not turn a generic SaaS dashboard template into the default answer.

## Brand tokens

- Brand accent: #6558D3 (provisional; retain the token until the brand is formally validated).
- Primary text: #171717.
- Secondary text: #666666.
- Neutral canvas: #FFFFFF.
- Secondary neutral surface: #FAFAFA.
- Neutral divider: #E5E5E5.
- Marketplace colors are contextual identifiers only and must never imply official endorsement.

Tokens define roles, not a mandatory page background. Public pages may introduce justified tonal contrast and image-led sections while preserving Luminar's brand identity.

## Visual craft

- Start with a clear visual concept and one dominant focal point.
- Build a deliberate composition before choosing components.
- Use typography as a visual element: expressive scale, hierarchy, line breaks, tracking, and alignment.
- Use editorial, asymmetric, split-screen, full-bleed, layered, or modular composition as appropriate; do not default to centered hero plus three equal cards.
- Use imagery, illustration, product visuals, diagrams, depth, and negative space intentionally.
- Maintain coherent image crops, contrast, spacing, rhythm, and section transitions.
- Avoid generic gradients, glassmorphism, glowing orbs, repeated card grids, and decoration without a clear reason.
- Reference sites may inform only the specific technique the user identifies. Never copy reference branding, theme, subject, copy, palette, fonts, composition, or assets unless the user explicitly asks.

## Motion capabilities

Motion is part of the design toolkit, not a default requirement. Choose deliberately:

- Pinned / sticky scroll scenes and scroll-scrubbed timelines for narrative marketing experiences.
- Scroll-synchronized video or frame sequences with poster and static fallback.
- Restrained parallax, layered depth, and scene transitions.
- Masked typography, staged text reveals, and focus transitions.
- SVG path drawing, hotspots, progressive disclosure, and progress indicators.
- Image zoom, pointer tilt on hover-capable devices, and polished micro-interactions.
- Count-up only for verified values, never invented metrics.

Read docs/OPEN_DESIGN_MOTION_PLAYBOOK.md for the full tool-selection, implementation, accessibility, and performance rules.

## Surface rules

- Marketing / landing pages: may be expressive, image-led, editorial, cinematic, and motion-rich. Make the first viewport immediately useful and choose only a few memorable motion moments.
- Seller / Affiliate workspaces: premium and carefully composed, but optimized for repeated use, rapid scanning, clear data, and quick action. Use concise transitions and feedback; do not add long pinned stories, parallax behind data, or delayed reveals to operational tasks.

## Quality gate

A prototype is not visually complete because it compiles. Review the actual page at desktop, tablet, and mobile sizes. Check hierarchy, typography, composition, image quality, contrast, spacing, motion continuity, keyboard and touch behavior, and reduced-motion behavior. Keep content readable and fully available when motion or media is unavailable.

Preserve truthful product states, real data, accessibility, and Luminar's own identity.
