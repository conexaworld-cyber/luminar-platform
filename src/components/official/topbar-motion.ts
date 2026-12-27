// Shared by the authenticated React dashboard and the standalone demo.
export function attachOfficialTopbarMotion(header: HTMLElement) {
  let compact = false;
  function update() {
    // Hysteresis prevents layout changes/scroll anchoring from flipping the state
    // repeatedly around the threshold. Only document scrolling changes the bar.
    const y = Math.max(0, window.scrollY);
    const next = compact ? y > 12 : y >= 64;
    if (next !== compact) {
      compact = next;
      header.toggleAttribute("data-compact", compact);
    }
  }
  update();
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("pageshow", update);
  return () => {
    window.removeEventListener("scroll", update);
    window.removeEventListener("pageshow", update);
    header.removeAttribute("data-compact");
  };
}

export const officialTopbarCss = `
:is(.official-painel, html[data-luminar-official-demo]) .topbar {
  --topbar-motion: 240ms cubic-bezier(.2,.8,.2,1);
  overflow-anchor: none;
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar-in {
  transition: padding-block var(--topbar-motion), gap var(--topbar-motion);
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar .crumb {
  min-width: 0;
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar .crumb .home {
  display: block;
  width: fit-content;
  max-height: 1.5rem;
  font-size: var(--fs-sm);
  font-weight: 400;
  line-height: 1.5;
  color: var(--texto-2);
  opacity: 1;
  transform: translateY(0);
  transition: max-height var(--topbar-motion), opacity 160ms ease,
    transform var(--topbar-motion), visibility 0s;
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar .crumb b {
  display: block;
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar .topbar-action {
  flex-shrink: 0;
  transition: padding var(--topbar-motion), min-height var(--topbar-motion),
    font-size var(--topbar-motion), gap var(--topbar-motion),
    background 150ms, transform 150ms, border-color 150ms;
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar .topbar-action .i {
  transition: width var(--topbar-motion), height var(--topbar-motion);
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar[data-compact] .topbar-in {
  padding-block: .375rem;
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar[data-compact] .crumb .home:not(:focus) {
  max-height: 0;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transform: translateY(-.375rem);
  transition: max-height var(--topbar-motion), opacity 160ms ease,
    transform var(--topbar-motion), visibility 0s 240ms;
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar[data-compact] .topbar-action {
  min-height: 2.25rem;
  padding: .25rem .75rem;
  font-size: var(--fs-xs);
  gap: .375rem;
}
:is(.official-painel, html[data-luminar-official-demo]) .topbar[data-compact] .topbar-action .i {
  width: 1rem;
  height: 1rem;
}
@media (max-width: 30rem) {
  :is(.official-painel, html[data-luminar-official-demo]) .topbar-in { gap: .5rem; }
  :is(.official-painel, html[data-luminar-official-demo]) .topbar .crumb b {
    overflow-wrap: anywhere;
  }
}
@media (pointer: coarse) {
  :is(.official-painel, html[data-luminar-official-demo]) .topbar[data-compact] .topbar-action {
    min-height: var(--h-ctl);
  }
}
/* Keep demonstration status outside the requested clean header. */
html[data-luminar-official-demo] .demo-mobile-note { display: none; }
@media (max-width: 52rem) {
  html[data-luminar-official-demo] .demo-mobile-note {
    display: block;
    max-width: 76rem;
    margin: .75rem auto 0;
    padding-inline: 1rem;
    color: var(--texto-2);
    font-size: var(--fs-xs);
  }
}
@media (prefers-reduced-motion: reduce) {
  :is(.official-painel, html[data-luminar-official-demo]) .topbar * {
    transition: none !important;
  }
}
`;
