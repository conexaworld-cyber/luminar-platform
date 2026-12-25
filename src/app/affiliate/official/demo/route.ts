import { isAuthFeatureEnabled } from "@/lib/supabase/config";
import { painelDemoMarkup } from "@/components/official/painelDemo-markup";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  if (isAuthFeatureEnabled() || process.env.VERCEL_ENV === "production") {
    return Response.redirect(new URL("/affiliate/official", request.url));
  }

  return new Response(painelDemoMarkup, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    }
  });
}
