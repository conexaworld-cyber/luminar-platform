import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig, isAuthFeatureEnabled } from "@/lib/supabase/config";

import { SESSION_ONLY_COOKIE, sessionCookieOptions } from "@/lib/supabase/session-persistence";

export async function proxy(request: NextRequest) {
  const config = getSupabasePublicConfig();
  const isSensitiveEmailLink = request.nextUrl.pathname === "/auth/email-link";

  function createResponse() {
    const response = NextResponse.next({ request });
    if (isSensitiveEmailLink) {
      response.headers.set("Cache-Control", "private, no-store");
      // A native POST under no-referrer can send Origin: null. Preserve
      // the origin check without forwarding the recovery URL or token.
      const recoveryForm = request.nextUrl.searchParams.get("type") === "recovery"
        && request.nextUrl.searchParams.has("token_hash");
      response.headers.set("Referrer-Policy", recoveryForm ? "strict-origin" : "no-referrer");
    }
    return response;
  }

  let supabaseResponse = createResponse();

  if (!isAuthFeatureEnabled() || !config) {
    return supabaseResponse;
  }

  const sessionOnly = request.cookies.get(SESSION_ONLY_COOKIE)?.value === "1";
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, responseHeaders) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));

        supabaseResponse = createResponse();

        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, sessionCookieOptions(options, sessionOnly));
        });

        Object.entries(responseHeaders).forEach(([name, value]) => {
          supabaseResponse.headers.set(name, value);
        });
      }
    }
  });

  try {
    // getClaims validates the JWT signature and refreshes the cookie session.
    // Server actions still call getUser() before sensitive operations.
    await supabase.auth.getClaims();
  } catch {
    // Public pages remain available during a transient Auth provider outage.
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"
  ]
};
