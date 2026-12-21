import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { getSupabasePublicConfig, isAuthEmailAllowed, isAuthFeatureEnabled, isHostedAuthPilot } from "@/lib/supabase/config";

export async function createSupabaseServerClient() {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  const pilot = isHostedAuthPilot() && isAuthFeatureEnabled();
  // PKCE cookies must be created and consumed on the same stable preview host.
  if (pilot && (await headers()).get("host") !== new URL(config.siteUrl).host) return null;
  const cookieStore = await cookies();

  const client = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet, _headers) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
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
