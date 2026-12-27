import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { painelDemoMarkup } from "@/components/official/painelDemo-markup";

import { officialScrollCss } from "@/components/official/scroll-policy";

import { attachOfficialTopbarMotion, officialTopbarCss } from "@/components/official/topbar-motion";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  if (isAuthFeatureEnabled() || process.env.VERCEL_ENV === "production") {
    return Response.redirect(new URL("/affiliate/official", request.url));
  }

  const markup = painelDemoMarkup
    .replace('<html lang="pt-BR">', '<html lang="pt-BR" data-luminar-official-demo>')
    .replace("</body>", "<style>" + officialScrollCss + officialTopbarCss + ".demo-side-note{margin-top:auto;font-size:.75rem;color:var(--texto-2)}html[data-luminar-official-demo] .topbar[data-compact] .totop{display:grid}html[data-luminar-official-demo] .topbar[data-compact] .wl-pill,html[data-luminar-official-demo] .topbar[data-compact] .wl-av{height:2.125rem}html[data-luminar-official-demo] .topbar:not([data-compact]) .totop{display:none}@media(max-width:52rem){.demo-side-note{display:none}}@media(pointer:coarse){html[data-luminar-official-demo] .topbar[data-compact] .topbar-action{min-height:44px}}" + "</style><script>(" + attachOfficialTopbarMotion.toString() + ")(document.querySelector('.topbar'));</script></body>")
    .replace('<nav class="nav" id="nav-side"></nav>', '<nav class="nav" id="nav-side"></nav><p class="demo-side-note">Prévia demonstrativa</p>')
    .replace('<main class="page" id="view">', '<p class="demo-mobile-note">Prévia demonstrativa</p><main class="page" id="view">')
    .replace('class="btn btn-or btn-sm" id="open-link"', 'class="btn btn-or btn-sm topbar-action" id="open-link" aria-label="Gerar link"')
    // The catalog tab is now real-data only. The isolated demo has no session or
    // provider credential; leave the existing toolbar but never inject fake offers.
    .replace("Escolha o que divulgar e pegue seu link com comissão.", "Catálogo oficial da Shopee — disponível em conta autenticada no ambiente habilitado.")
    .replace(/  function productsBody\(\) \{[\s\S]*?\n  \}\n  var PER/, `  function productsBody() {
    $('#pager').hidden = true;
    $('#pager').innerHTML = '';
    $('#pcount').textContent = '';
    $('#pbody').innerHTML = '<div class="card">' + empty('tag', 'Catálogo real indisponível nesta prévia', 'Entre no ambiente habilitado para consultar ofertas oficiais da Shopee. Nenhum produto fictício será exibido nesta aba.') + '</div>';
  }

  var PER`)
    .replace('<aside class="side" aria-label="Menu principal">', '<aside class="side" aria-label="Menu principal" tabindex="0">');

  return new Response(markup, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    }
  });
}

