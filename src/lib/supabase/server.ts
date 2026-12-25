import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { getSupabasePublicConfig, isAuthEmailAllowed, isAuthFeatureEnabled, isHostedAuthPilot } from "@/lib/supabase/config";

import { SESSION_ONLY_COOKIE, sessionCookieOptions } from "@/lib/supabase/session-persistence";

export async function createSupabaseServerClient(rememberMe?: boolean) {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  const pilot = isHostedAuthPilot() && isAuthFeatureEnabled();
  // PKCE cookies must be created and consumed on the same stable preview host.
  if (pilot && (await headers()).get("host") !== new URL(config.siteUrl).host) return null;
  const cookieStore = await cookies();

  const sessionOnly = rememberMe === undefined ? cookieStore.getAll().some(cookie => cookie.name === SESSION_ONLY_COOKIE && cookie.value === "1") : !rememberMe;

  const client = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet, _headers) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, sessionCookieOptions(options, sessionOnly));
          });
          if (rememberMe !== undefined) {
            if (sessionOnly) cookieStore.set(SESSION_ONLY_COOKIE, "1", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
            else cookieStore.set(SESSION_ONLY_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
          }
        } catch {
          // Server Components cannot write cookies. The Proxy refreshes sessions
          // and applies refresh-related cache headers on the response.
        }
      }
    }
  });

  if (pilot) {
    // All server actions and workspace reads use this client. Refuse an existing
    // non-pilot session even if it belongs to another app on the shared project.
    try {
      const { data, error } = await client.auth.getUser();
      if (error && error.name !== "AuthSessionMissingError") return null;
      if (data.user && !isAuthEmailAllowed(data.user.email)) return null;
    } catch { return null; }
  }
  return client;
}
