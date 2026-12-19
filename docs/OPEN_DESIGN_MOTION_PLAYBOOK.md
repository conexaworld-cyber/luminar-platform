# Open Design — Motion & Visual Craft Playbook

## Purpose

This playbook adds reusable web-design and motion capabilities to the Open Design workflow. It is based on the interaction techniques described in the user-supplied reference prompt, not on that example's subject, brand, art direction, content, or assets.

The goal is to make websites feel intentionally art-directed, polished, memorable, and alive instead of looking like generic component-library templates. The agent must choose techniques that serve the page's message and user journey; this is a capability library, not a mandatory visual recipe.

## Reference-use boundary

Use only the transferable techniques:

- scroll-linked and scroll-triggered motion;
- pinned / sticky storytelling sections;
- video or image-sequence scrubbing controlled by scroll progress;
- layered compositions, restrained parallax, and depth;
- masked typography and staged text reveals;
- cinematic transitions, soft atmospheric layers, and controlled blur;
- interactive hotspots and progressive information disclosure;
- animated SVG paths, data visualizations, and truthful count-ups;
- perspective / tilt interactions and image zoom on cards;
- overlapping panels, progress indicators, and responsive scene choreography.

Do **not** copy or reuse the reference's name, company concept, environmental subject matter, moss / island / mountain imagery, copy, palette, typography choices, exact layout, timing values, coordinates, video, image URLs, logos, or other assets. Do not make Luminar look like that reference. Luminar must keep its own product strategy, brand decisions, audience, content, and visual identity.

## 1. Art direction before components

Before writing JSX or assembling cards, define a visual concept for the actual page:

1. What should the visitor understand or feel first?
2. What is the dominant visual anchor (product interface, custom illustration, photography, typography, diagram, or another real asset)?
3. What composition best communicates it (editorial, asymmetric, full-bleed, split-screen, layered, modular, or restrained)?
4. What typographic hierarchy, contrast, spacing, surface/material language, and image treatment make the page recognizable?
5. Which two or three moments deserve motion, and what does each movement explain or emphasize?

Do not begin with a generic hero + three equal cards + logo strip + generic feature grid unless that composition is genuinely right for the brief. Avoid default gradients, glass cards, floating orbs, gratuitous glow, and repetitive centered layouts. Use full-bleed imagery, oversized typography, strong crop, layered depth, dark/light section contrast, or asymmetric grids when justified by the brand and content. A strong static composition comes before animation; effects cannot rescue a weak layout.

## 2. Motion capability catalogue

Choose from these patterns only when they improve comprehension, hierarchy, atmosphere, or feedback.

### Scroll storytelling and pinned scenes

- A sticky stage may remain in view while the surrounding page scroll drives a short sequence.
- Map scroll progress monotonically to the timeline; scrolling backward must rewind naturally.
- Use pinned scenes for a genuine narrative or explanation, not as a navigation gimmick.
- Keep pinned duration proportionate (normally no more than about two to three viewport heights) and let users continue scrolling naturally to leave it.
- Keep the first viewport complete and readable before any scroll interaction. Never hide essential content until the user scrolls.
- A progress line or discreet chapter cue may communicate sequence position when useful.

### Scrubbed media and frame sequences

- A video may be scrubbed by scroll progress for a meaningful camera move or product reveal.
- Prefer a well-compressed video with a poster and direct time mapping when decoding performance is reliable.
- Use a pre-rendered frame sequence or a bounded canvas frame cache only when deterministic frame seeking is essential and its memory/network cost has been measured.
- Load only what is needed; handle metadata, seeking, resize, loading failure, and mobile fallback. Never depend on a third-party asset URL from the supplied example.
- Provide a static poster or ordinary content flow when video, canvas, or advanced decoding is unavailable.

### Layering, parallax, and camera depth

- Compose foreground, subject, background, and atmospheric layers with deliberate scale and overlap.
- Use transforms for restrained depth. Keep the movement difference between decorative layers modest (roughly 15% of scroll distance or less).
- Parallax belongs on decorative imagery, not on paragraphs, controls, important numbers, or content users must read.
- Avoid or greatly reduce parallax on touch devices and short viewports.
- Pointer-follow camera offsets should be subtle, optional, and disabled for coarse pointers / reduced-motion preferences.

### Typography and reveal choreography

- Use typography as part of the composition: purposeful scale, line breaks, tracking, alignment, and negative space.
- Clip-path / overflow masks can reveal a headline or section title with a clean vertical or directional entrance.
- Words or lines can appear in sequence when the sequence supports the meaning; do not animate every word by default.
- Blur-to-focus can be used for brief scene transitions, but keep blur restrained and avoid animating large blurred layers continuously.
- Text must remain available to assistive technology and readable when animation is disabled.

### Interactive cards and depth

- Card imagery may zoom gently on hover; a card may use a restrained 3D tilt when the pointer is fine and hover-capable.
- Use the pointer position only for a small perspective response; reset cleanly on pointer leave.
- On touch, keyboard, and reduced-motion contexts, provide a stable non-tilting state with equivalent content and actions.
- Reveal secondary card copy on hover only when it is also available by focus and tap, without hiding essential information.

### Hotspots, paths, and data moments

- Hotspots can progressively disclose contextual details on click / keyboard activation.
- SVG lines and charts may draw in when a real metric or relationship is introduced.
- Count-up animations are allowed only for real, sourced values with a defined unit and period. Never invent demo values, sales, commissions, customer counts, or outcomes to create visual impact.
- Keep the final value available immediately to screen readers and when reduced motion is active. Animate a visual layer, not the semantic value repeatedly.

### Section transitions and overlapping panels

- A light or dark content surface may enter over a previous scene when the transition clarifies a new chapter.
- Use rounded panel overlap, image masks, or layered transitions with restraint and consistent geometry.
- Avoid transitions that obscure navigation, trap scroll, create unexpected horizontal overflow, or make content difficult to reach.

## 3. Tool selection and Open Design skills

Use the least complex tool that can deliver the intended result, and preserve the project's existing stack.

- CSS transitions / keyframes: simple hover, focus, state, and predetermined decorative motion.
- CSS scroll-driven animations: prefer when supported and suitable; use feature detection and ensure the static content is already visible.
- Motion for React: use the installed `motion` package and `useScroll` / `useTransform` when scroll progress must compose with React values, layout, gestures, or springs.
- GSAP ScrollTrigger: use for complex pinned scenes, sequenced timelines, scrubbed media, or advanced scroll choreography when the runtime dependency is available and justified. Do not assume GSAP is installed; check before importing or adding it.
- Canvas / WebGL: only for a visual effect that cannot be achieved cleanly with normal DOM, CSS, SVG, or video.

When the corresponding official Open Design skills are available, invoke them for the relevant work:

- `gsap-scrolltrigger` — pinning, scrub, scroll progress, and scroll-triggered timelines.
- `animate` — purposeful UI animation, easing, interruption, and reduced-motion behavior.
- `emilkowalski-motion` — final motion polish and micro-interactions after the composition exists.
- `motion-design` — narrative beats, visual continuity, typography choreography, and motion-led scenes.
- `web-design-guidelines` — visual / interaction quality review.

Skill availability must be checked in the active Open Design workspace. Never claim a skill was invoked if it was not. If a skill is unavailable, apply this playbook directly instead of inventing a tool call.

## 4. Surface-specific motion policy

### Marketing pages, landing pages, and editorial experiences

These surfaces may use expressive art direction, immersive imagery, layered compositions, scroll storytelling, pinned sections, media scrubbing, distinctive transitions, and more pronounced visual motion. Use a few memorable moments rather than animating everything.

### Authenticated product, Seller, and Affiliate workspaces

These surfaces are used repeatedly and must prioritize speed, scanning, clarity, and control. Premium visual quality still matters, but use motion selectively:

- fast feedback for actions and state changes;
- purposeful transitions between related panels or states;
- subtle, one-time entrance for a small number of important elements;
- meaningful chart drawing or progress changes when backed by real data.

Do not add long pinned scroll stories, slow reveals, floating decorative objects, parallax behind data, or repeated entrance animations to frequently used tables, forms, catalogues, dashboards, or navigation. Do not delay access to operational content for a visual sequence.

## 5. Performance, accessibility, and responsive rules

- Prefer `transform` and `opacity`; avoid animating layout properties such as `top`, `left`, `width`, `height`, `margin`, or `padding` unless there is no suitable alternative.
- Avoid large continuously animated filters, backdrop filters, and blur. Use them sparingly and profile on a real device.
- Never add a raw scroll listener that writes React state on every scroll event. Use CSS scroll timelines, Motion, or ScrollTrigger appropriately.
- Clean up observers, event listeners, animation instances, video callbacks, and animation frames on unmount.
- Respect `prefers-reduced-motion`: remove pinned scrubbing and parallax, show final/static content, and preserve the same information and actions.
- Provide a no-JavaScript / failed-script readable state. Content must not remain invisible if an animation fails.
- Support keyboard navigation, visible focus, touch input, zoom, and narrow viewports.
- Do not hijack the wheel, rewrite scroll deltas, or force one-scroll-tick-per-slide behavior.
- Lazy-load non-critical media; provide correct aspect ratios and posters; avoid autoplay with audio.
- Keep mobile behavior intentional: simplify or remove pointer tilt, parallax, and heavy video sequences when needed.
- Do not trade readability, contrast, or control affordance for visual effects.

## 6. Required design and implementation workflow

1. **Inspect** the page, project design system, brand constraints, content, and the current component stack.
2. **Art-direct** one representative first viewport / hero frame before building the rest of the page.
3. **Map the experience** into sections and identify the small set of scroll / interaction moments that earn their place.
4. **Select skills and tools** from the rules above; record any dependency that is truly required before installing it.
5. **Build the static experience first** with complete copy, responsive structure, and visible fallback states.
6. **Add motion progressively** to the selected moments; keep content usable without motion.
7. **Review visually** at desktop, tablet, and mobile widths. Check typography, spacing, crop, alignment, composition, transition continuity, and motion timing.
8. **Test behavior**: scroll forward/backward, keyboard, touch, reduced motion, media failure, resizing, and loading.
9. **Polish** the two or three weakest visual details rather than adding more effects.
10. **Report honestly** which skills were actually used, which viewports / behaviors were tested, and which remain unverified.

## 7. Acceptance criteria

A web design is not complete merely because it compiles. It should:

- have a distinctive, intentional art direction instead of an unmodified generic SaaS template;
- use composition, typography, imagery, contrast, and spacing as a coherent system;
- have a clear visual anchor and a strong first viewport;
- use motion to explain, guide, transition, or give feedback — not as decoration without purpose;
- feel coherent from hero through footer and across all responsive sizes;
- remain readable, accessible, keyboard- and touch-operable, and complete with reduced motion;
- preserve truthful product data, product states, and the project's existing brand identity;
- avoid copying any reference brand, copy, palette, assets, or subject matter unless the user explicitly requests that reuse.

A page may be intentionally still. It may not be generic by default.
