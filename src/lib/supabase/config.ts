const ALLOWED_AUTH_PATHS = new Set([
  "/",
  "/onboarding",
  "/legal/review",
  "/email-confirmation",
  "/update-password",
  "/login",
  "/seller",
  "/affiliate",
  "/privacy"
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

    if (supabaseUrl.protocol !== "https:" && supabaseUrl.hostname !== "localhost" &&
      !(process.env.LUMINAR_DISPOSABLE_DB === "yes" && process.env.GITHUB_ACTIONS === "true" &&
        url === "http://127.0.0.1:54321" && configuredSiteUrl === "http://localhost:3000")) {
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
 * Real Auth stays disabled until legal documents are published, SMTP and exact
 * redirects are configured, and server-only signing/admin keys are present.
 */
export function isAuthFeatureEnabled(): boolean {
  const signingSecret = process.env.LEGAL_CONSENT_SIGNING_SECRET;
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

  return (
    process.env.LUMINAR_AUTH_ENABLED === "true" &&
    process.env.LUMINAR_LEGAL_CONSENT_READY === "true" &&
    typeof signingSecret === "string" &&
    signingSecret.length >= 32 &&
    typeof supabaseSecretKey === "string" &&
    supabaseSecretKey.startsWith("sb_secret_") &&
    getSupabasePublicConfig() !== null
  );
}

/**
 * CSV import remains closed until the matching atomic database migration is
 * deployed and real Auth/legal consent are enabled for the workspace.
 */
export function isSellerCatalogCsvImportEnabled(): boolean {
  return process.env.LUMINAR_SELLER_CSV_IMPORT_RELEASED === "true" && isAuthFeatureEnabled();
}

/** Test-only gate: a hosted flag can never enable the unapproved proposal. */
export function isAffiliateFavoritesLocalEnabled(): boolean {
  return process.env.GITHUB_ACTIONS === "true" &&
    process.env.LUMINAR_DISPOSABLE_DB === "yes" &&
    process.env.LUMINAR_AFFILIATE_FAVORITES_LOCAL_TEST === "true" &&
    !process.env.VERCEL_ENV &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === "http://127.0.0.1:54321" &&
    process.env.NEXT_PUBLIC_SITE_URL === "http://localhost:3000" &&
    isAuthFeatureEnabled();
}

/** Link generation remains closed on every hosted environment until enrollment is reviewed. */
export function isAffiliateLinksLocalEnabled(): boolean {
  return isAffiliateFavoritesLocalEnabled() &&
    process.env.LUMINAR_AFFILIATE_LINKS_LOCAL_TEST === "true";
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

export function getAuthCallbackUrl(
  nextPath: string,
  legalAcceptanceToken?: string
): string | null {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  const callback = new URL("/auth/callback", config.siteUrl);
  callback.searchParams.set("next", getSafeInternalPath(nextPath));
  if (legalAcceptanceToken) {
    callback.searchParams.set("legal_acceptance", legalAcceptanceToken);
  }
  return callback.toString();
}
