import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: m.create }));
vi.mock("@/lib/legal/legal-documents", () => ({ getCurrentLegalDocuments: vi.fn(), hasCurrentLegalAcceptances: vi.fn() }));
vi.mock("@/lib/legal/record-acceptances", () => ({ recordLegalAcceptancesForUser: vi.fn() }));

import { registerAccount, loginAccount, requestPasswordRecovery } from "@/app/actions/auth";

describe("uninvited preview authentication attempts", () => {
  beforeEach(() => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "integration/shopee-workspaces");
    vi.stubEnv("VERCEL_BRANCH_URL", "branch.vercel.app");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://branch.vercel.app");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_test");
    vi.stubEnv("LEGAL_CONSENT_SIGNING_SECRET", "a".repeat(32));
    vi.stubEnv("LUMINAR_AUTH_ENABLED", "true");
    vi.stubEnv("LUMINAR_LEGAL_CONSENT_READY", "true");
    vi.stubEnv("LUMINAR_AUTH_PILOT_EMAIL", "invited@example.test");
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
  it("refuses signup and login before creating any client", async () => {
    const email = "other@example.test", password = "synthetic-test-password";
    expect((await registerAccount({ name: "Test", email, password, termsAccepted: true, privacyAcknowledged: true })).status).toBe("error");
    expect((await loginAccount({ email, password })).status).toBe("error");
    expect(m.create).not.toHaveBeenCalled();
  });
  it("returns generic recovery result without sending mail", async () => {
    expect((await requestPasswordRecovery({ email: "other@example.test" })).status).toBe("success");
    expect(m.create).not.toHaveBeenCalled();
  });
});
