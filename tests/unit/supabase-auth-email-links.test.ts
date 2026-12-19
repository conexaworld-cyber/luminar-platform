import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/config", async () => {
  const actual = await vi.importActual<typeof import("@/lib/supabase/config")>("@/lib/supabase/config");
  return { ...actual };
});

import {
  getSafeSupabaseAuthEmailLink,
  getSafeSupabaseAuthRecoveryTokenHash
} from "@/lib/supabase/email-links";

const supabaseUrl = "https://project-ref.supabase.co";
const siteUrl = "https://luminar-platform-app.vercel.app";
const acceptanceToken = "a".repeat(64);
const recoveryTokenHash = "b".repeat(64);

function signupLink(overrides: {
  host?: string;
  path?: string;
  type?: string;
  token?: string | null;
  redirectTo?: string;
} = {}) {
  const redirectTo = overrides.redirectTo ?? `${siteUrl}/auth/callback?next=%2Fonboarding&legal_acceptance=${acceptanceToken}`;
  const url = new URL(`${overrides.host ?? supabaseUrl}${overrides.path ?? "/auth/v1/verify"}`);
  if (overrides.token !== null) url.searchParams.set("token", overrides.token ?? "valid-one-time-token-hash");
  url.searchParams.set("type", overrides.type ?? "email");
  url.searchParams.set("redirect_to", redirectTo);
  return url.toString();
}

function recoveryLink(redirectTo = `${siteUrl}/auth/callback?next=%2Fupdate-password`) {
  const url = new URL(`${supabaseUrl}/auth/v1/verify`);
  url.searchParams.set("token", "valid-recovery-token-hash");
  url.searchParams.set("type", "recovery");
  url.searchParams.set("redirect_to", redirectTo);
  return url.toString();
}

describe("Supabase Auth email interstitial URL validation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function configurePublicUrls() {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", supabaseUrl);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_unit_test");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", siteUrl);
  }

  it("accepts a signup confirmation URL that returns to the signed legal callback", () => {
    configurePublicUrls();
    const result = getSafeSupabaseAuthEmailLink(signupLink());

    expect(result?.purpose).toBe("signup");
    expect(result?.href).toBe(signupLink());
  });

  it("accepts the supported signup confirmation type alias", () => {
    configurePublicUrls();

    expect(getSafeSupabaseAuthEmailLink(signupLink({ type: "signup" }))?.purpose).toBe("signup");
  });

  it("accepts recovery only when it returns to the protected password-update route", () => {
    configurePublicUrls();

    expect(getSafeSupabaseAuthEmailLink(recoveryLink())?.purpose).toBe("recovery");
  });

  it("accepts a recovery TokenHash for the explicit same-origin POST flow", () => {
    configurePublicUrls();

    expect(getSafeSupabaseAuthRecoveryTokenHash(recoveryTokenHash, "recovery")).toEqual({
      purpose: "recovery",
      tokenHash: recoveryTokenHash
    });
  });

  it("rejects unsupported, malformed or overlong recovery TokenHash values", () => {
    configurePublicUrls();

    expect(getSafeSupabaseAuthRecoveryTokenHash(recoveryTokenHash, "email")).toBeNull();
    expect(getSafeSupabaseAuthRecoveryTokenHash("short", "recovery")).toBeNull();
    expect(getSafeSupabaseAuthRecoveryTokenHash("x".repeat(257), "recovery")).toBeNull();
    expect(getSafeSupabaseAuthRecoveryTokenHash("x".repeat(64) + ".", "recovery")).toBeNull();
  });

  it("rejects an external confirmation host and a non-verification path", () => {
    configurePublicUrls();

    expect(getSafeSupabaseAuthEmailLink(signupLink({ host: "https://attacker.example" }))).toBeNull();
    expect(getSafeSupabaseAuthEmailLink(signupLink({ path: "/redirect" }))).toBeNull();
  });

  it("rejects a redirect to another site or arbitrary callback path", () => {
    configurePublicUrls();

    expect(getSafeSupabaseAuthEmailLink(signupLink({
      redirectTo: "https://attacker.example/auth/callback?next=%2Fonboarding"
    }))).toBeNull();
    expect(getSafeSupabaseAuthEmailLink(signupLink({
      redirectTo: `${siteUrl}/admin?next=%2Fonboarding`
    }))).toBeNull();
  });

  it("rejects a signup link without the signed legal token", () => {
    configurePublicUrls();
    const redirectTo = `${siteUrl}/auth/callback?next=%2Fonboarding`;

    expect(getSafeSupabaseAuthEmailLink(signupLink({ redirectTo }))).toBeNull();
  });

  it("rejects recovery links that carry signup parameters or point elsewhere", () => {
    configurePublicUrls();

    expect(getSafeSupabaseAuthEmailLink(recoveryLink(
      `${siteUrl}/auth/callback?next=%2Fonboarding&legal_acceptance=${acceptanceToken}`
    ))).toBeNull();
  });

  it("rejects malformed, missing, overlong or unsupported links", () => {
    configurePublicUrls();

    expect(getSafeSupabaseAuthEmailLink(null)).toBeNull();
    expect(getSafeSupabaseAuthEmailLink("not a URL")).toBeNull();
    expect(getSafeSupabaseAuthEmailLink(signupLink({ token: null }))).toBeNull();
    expect(getSafeSupabaseAuthEmailLink(signupLink({ type: "email_change" }))).toBeNull();
    expect(getSafeSupabaseAuthEmailLink("x".repeat(8193))).toBeNull();
  });

  it("fails closed if the production public Supabase configuration is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");

    expect(getSafeSupabaseAuthEmailLink(signupLink())).toBeNull();
    expect(getSafeSupabaseAuthRecoveryTokenHash(recoveryTokenHash, "recovery")).toBeNull();
  });
});
