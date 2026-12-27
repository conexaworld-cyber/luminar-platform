// Shared by Next.js pages and the isolated, founder-provided dashboard document.
// Hide the chrome, not the scrollable content.
export const officialScrollCss = `
html {
  scrollbar-width: none;
}
html::-webkit-scrollbar {
  display: none;
}
.official-painel .side,
html[data-luminar-official-demo] .side {
  overflow-y: auto;
  scrollbar-width: none;
  overscroll-behavior-y: contain;
}
.official-painel .side::-webkit-scrollbar,
html[data-luminar-official-demo] .side::-webkit-scrollbar {
  display: none;
}
.official-painel .side > *,
html[data-luminar-official-demo] .side > * {
  flex-shrink: 0;
}
`;
