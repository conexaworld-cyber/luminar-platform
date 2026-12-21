import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  authEnabled: vi.fn(),
  createClient: vi.fn(),
  verifyOtp: vi.fn(),
  signOut: vi.fn()
}));

vi.mock("@/lib/supabase/config", async () => {
  const actual = await vi.importActual<typeof import("@/lib/supabase/config")>("@/lib/supabase/config");
  return { ...actual, isAuthFeatureEnabled: mocks.authEnabled };
});
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createClient
}));

import { POST } from "@/app/auth/confirm/route";

const siteUrl = "https://luminar-platform-app.vercel.app";
const tokenHash = "a".repeat(64);

function request(options: { origin?: string; token?: string; type?: string } = {}) {
  const body = new URLSearchParams({
    token_hash: options.token ?? tokenHash,
    type: options.type ?? "recovery"
  });
  return new NextRequest(`${siteUrl}/auth/confirm`, {
    method: "POST",
    headers: {
      origin: options.origin ?? siteUrl,
      "content-type": "application/x-www-form-urlencoded"
    },
    body
  });
}

describe("Supabase recovery confirmation route", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project-ref.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_unit_test");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", siteUrl);
    mocks.authEnabled.mockReturnValue(false);
    mocks.verifyOtp.mockResolvedValue({
      data: {
        session: { access_token: "test-session-token" },
        user: { id: "test-user", email_confirmed_at: "2026-12-18T00:00:00.000Z" }
      },
      error: null
    });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.createClient.mockResolvedValue({
      auth: {
        verifyOtp: mocks.verifyOtp,
        signOut: mocks.signOut
      }
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("does not consume a recovery token while Auth is disabled", async () => {
    const response = await POST(request());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${siteUrl}/login?auth=disabled`);
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });

  it("rejects cross-origin POST requests before creating a Supabase client", async () => {
    mocks.authEnabled.mockReturnValue(true);

    const response = await POST(request({ origin: "https://attacker.example" }));

    expect(response.status).toBe(403);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("verifies a recovery TokenHash and redirects to the password update form", async () => {
    mocks.authEnabled.mockReturnValue(true);

    const response = await POST(request());

    expect(mocks.verifyOtp).toHaveBeenCalledWith({
      token_hash: tokenHash,
      type: "recovery"
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${siteUrl}/update-password`);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("rejects a recovered session for an uninvited preview account", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_GIT_COMMIT_REF", "integration/shopee-workspaces");
    vi.stubEnv("VERCEL_BRANCH_URL", "luminar-platform-app.vercel.app");
    vi.stubEnv("LUMINAR_AUTH_PILOT_EMAIL", "invited@example.test");
    mocks.authEnabled.mockReturnValue(true);
    mocks.verifyOtp.mockResolvedValue({
      data: {
        session: { access_token: "synthetic" },
        user: { id: "other-user", email: "other@example.test", email_confirmed_at: "2026-12-18T00:00:00.000Z" }
      }, error: null
    });
    const response = await POST(request());
    expect(response.headers.get("location")).toBe(`${siteUrl}/forgot-password?status=expired`);
    expect(mocks.signOut).toHaveBeenCalled();
  });

  it("fails closed for invalid types and token hashes", async () => {
    mocks.authEnabled.mockReturnValue(true);

    const invalidType = await POST(request({ type: "email" }));
    const invalidToken = await POST(request({ token: "short" }));

    expect(invalidType.headers.get("location")).toBe(`${siteUrl}/forgot-password?status=invalid-link`);
    expect(invalidToken.headers.get("location")).toBe(`${siteUrl}/forgot-password?status=invalid-link`);
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });

  it("does not create a password recovery session for an unconfirmed account", async () => {
    mocks.authEnabled.mockReturnValue(true);
    mocks.verifyOtp.mockResolvedValue({
      data: {
        session: { access_token: "test-session-token" },
        user: { id: "test-user", email_confirmed_at: null }
      },
      error: null
    });

    const response = await POST(request());

    expect(response.headers.get("location")).toBe(`${siteUrl}/forgot-password?status=expired`);
    expect(mocks.signOut).toHaveBeenCalled();
  });
});
