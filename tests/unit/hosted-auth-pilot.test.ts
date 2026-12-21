import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAuthEmailAllowed, isAuthFeatureEnabled } from "@/lib/supabase/config";

const email = "invited@example.test";
const branchHost = "luminar-test.vercel.app";

describe("restricted hosted auth pilot", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "integration/shopee-workspaces");
    vi.stubEnv("VERCEL_BRANCH_URL", branchHost);
    vi.stubEnv("LUMINAR_AUTH_PILOT_EMAIL", email);
    vi.stubEnv("LUMINAR_AUTH_ENABLED", "true");
    vi.stubEnv("LUMINAR_LEGAL_CONSENT_READY", "true");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", `https://${branchHost}`);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
    vi.stubEnv("LEGAL_CONSENT_SIGNING_SECRET", "a".repeat(32));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("accepts only the invited normalized address", () => {
    expect(isAuthFeatureEnabled()).toBe(true);
    expect(isAuthEmailAllowed(" INVITED@EXAMPLE.TEST ")).toBe(true);
    for (const candidate of [null, undefined, "", "invited+other@example.test", "other@example.test"]) {
      expect(isAuthEmailAllowed(candidate)).toBe(false);
    }
  });
  it.each([
    ["LUMINAR_AUTH_PILOT_EMAIL", ""],
    ["LUMINAR_AUTH_PILOT_EMAIL", "*@example.test"],
    ["LUMINAR_AUTH_PILOT_EMAIL", "a@example.test,b@example.test"],
    ["VERCEL_GIT_COMMIT_REF", "other"],
    ["VERCEL_BRANCH_URL", ""],
    ["NEXT_PUBLIC_SITE_URL", "https://other.vercel.app"],
    ["NEXT_PUBLIC_SITE_URL", "https://luminar-test.vercel.app/elsewhere"],
    ["LUMINAR_LEGAL_CONSENT_READY", "false"],
    ["LUMINAR_AUTH_ENABLED", "false"],
  ])("fails closed with misconfigured %s", (key, value) => {
    vi.stubEnv(key, value);
    expect(isAuthFeatureEnabled()).toBe(false);
  });
  it("does not restrict non-preview local regression tests", () => {
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("LUMINAR_AUTH_PILOT_EMAIL", "");
    expect(isAuthEmailAllowed("other@example.test")).toBe(true);
    expect(isAuthFeatureEnabled()).toBe(true);
  });
});
