import { getSupabasePublicConfig } from "@/lib/supabase/config";

export type SupabaseAuthEmailPurpose = "signup" | "recovery";

export type SafeSupabaseAuthEmailLink = {
  href?: string;
  purpose: SupabaseAuthEmailPurpose;
  tokenHash?: string;
};

/**
 * Validate the one-time Supabase verification link without following it.
 * Email-security scanners may request this app page, but the confirmation
 * token is only consumed after the person clicks the explicit action.
 */
export function getSafeSupabaseAuthEmailLink(
  candidate: string | null | undefined
): SafeSupabaseAuthEmailLink | null {
  if (!candidate || candidate.length > 8192) return null;

  const config = getSupabasePublicConfig();
  if (!config) return null;

  try {
    const confirmationUrl = new URL(candidate);
    if (
      confirmationUrl.origin !== config.url ||
      confirmationUrl.pathname !== "/auth/v1/verify" ||
      confirmationUrl.username ||
      confirmationUrl.password ||
      confirmationUrl.hash
    ) {
      return null;
    }

    const token = confirmationUrl.searchParams.get("token");
    const type = confirmationUrl.searchParams.get("type");
    const redirectToValue = confirmationUrl.searchParams.get("redirect_to");
    if (!token || token.length > 1024 || !type || !redirectToValue) return null;

    const redirectTo = new URL(redirectToValue);
    if (
      redirectTo.origin !== config.siteUrl ||
      redirectTo.pathname !== "/auth/callback" ||
      redirectTo.username ||
      redirectTo.password ||
      redirectTo.hash
    ) {
      return null;
    }

    const nextPath = redirectTo.searchParams.get("next");
    const legalAcceptanceToken = redirectTo.searchParams.get("legal_acceptance");

    if (
      (type === "email" || type === "signup") &&
      nextPath === "/onboarding" &&
      typeof legalAcceptanceToken === "string" &&
      legalAcceptanceToken.length >= 32 &&
      legalAcceptanceToken.length <= 4096 &&
      redirectTo.searchParams.size === 2
    ) {
      return { href: confirmationUrl.toString(), purpose: "signup" };
    }

    if (
      type === "recovery" &&
      nextPath === "/update-password" &&
      legalAcceptanceToken === null &&
      redirectTo.searchParams.size === 1
    ) {
      return { href: confirmationUrl.toString(), purpose: "recovery" };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Validate a recovery TokenHash for the scanner-safe, server-side POST flow.
 * Only recovery is accepted here; signup continues through its signed legal
 * callback and cannot bypass the legal-acceptance proof.
 */
export function getSafeSupabaseAuthRecoveryTokenHash(
  tokenHash: string | null | undefined,
  type: string | null | undefined
): SafeSupabaseAuthEmailLink | null {
  if (
    type !== "recovery" ||
    typeof tokenHash !== "string" ||
    !/^[A-Za-z0-9_-]{32,256}$/.test(tokenHash)
  ) {
    return null;
  }

  if (!getSupabasePublicConfig()) return null;

  return { purpose: "recovery", tokenHash };
}
