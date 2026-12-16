const ALLOWED_AUTH_PATHS = new Set([
  "/",
  "/onboarding",
  "/email-confirmation",
  "/update-password",
  "/login",
  "/seller",
  "/affiliate"
]);

export type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
  siteUrl: string;
};

export function getSupabasePublicConfig(): SupabasePublicConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  if (!url || !publishableKey || !configuredSiteUrl) return null;

  try {
    const supabaseUrl = new URL(url);
    const siteUrl = new URL(configuredSiteUrl);

    if (supabaseUrl.protocol !== "https:" && supabaseUrl.hostname !== "localhost") {
      return null;
    }

    if (
      (siteUrl.protocol !== "https:" && siteUrl.hostname !== "localhost") ||
      siteUrl.username ||
      siteUrl.password ||
      siteUrl.pathname !== "/" ||
      siteUrl.search ||
      siteUrl.hash
    ) {
      return null;
    }

    return {
      url: supabaseUrl.origin,
      publishableKey,
      siteUrl: siteUrl.origin
    };
  } catch {
    return null;
  }
}

/**
 * Auth remains disabled until the provider, email delivery, redirects and legal
 * consent persistence have all been explicitly configured and verified.
 */
export function isAuthFeatureEnabled(): boolean {
  return (
    process.env.LUMINAR_AUTH_ENABLED === "true" &&
    process.env.LUMINAR_LEGAL_CONSENT_READY === "true" &&
    getSupabasePublicConfig() !== null
  );
}

export function getSafeInternalPath(
  candidate: string | null | undefined,
  fallback = "/onboarding"
): string {
  if (
    !candidate ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    candidate.includes("://")
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(candidate, "https://luminar.invalid");
    if (parsed.origin !== "https://luminar.invalid" || !ALLOWED_AUTH_PATHS.has(parsed.pathname)) {
      return fallback;
    }

    return parsed.pathname;
  } catch {
    return fallback;
  }
}

export function getAuthCallbackUrl(nextPath: string): string | null {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  const callback = new URL("/auth/callback", config.siteUrl);
  callback.searchParams.set("next", getSafeInternalPath(nextPath));
  return callback.toString();
}
