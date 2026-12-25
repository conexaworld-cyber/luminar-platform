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
    .replace("<html>", "<html data-luminar-official-demo>")
    .replace("</body>", "<style>" + officialScrollCss + officialTopbarCss + "</style><script>(" + attachOfficialTopbarMotion.toString() + ")(document.querySelector('.topbar'));</script></body>")
    .replace('<span class="tag-demo">Dados de exemplo</span>', '')
    .replace('<b>Minha conta</b><span>exemplo@luminar.com</span>', '<b>Prévia demonstrativa</b><span>exemplo@luminar.com</span>')
    .replace('<main class="page" id="view">', '<p class="demo-mobile-note">Prévia demonstrativa</p><main class="page" id="view">')
    .replace('class="btn btn-or btn-sm" id="open-link"', 'class="btn btn-or btn-sm topbar-action" id="open-link"')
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
