import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  getUser: vi.fn(), create: vi.fn(), headers: vi.fn(),
  config: vi.fn(), enabled: vi.fn(), pilot: vi.fn(), allowed: vi.fn()
}));
vi.mock("@supabase/ssr", () => ({ createServerClient: m.create }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [] }), headers: m.headers
}));
vi.mock("@/lib/supabase/config", () => ({
  getSupabasePublicConfig: m.config, isAuthFeatureEnabled: m.enabled,
  isHostedAuthPilot: m.pilot, isAuthEmailAllowed: m.allowed
}));
import { createSupabaseServerClient } from "@/lib/supabase/server";

describe("hosted pilot server client", () => {
  const client = { auth: { getUser: m.getUser } };
  beforeEach(() => {
    m.config.mockReturnValue({ url: "https://example.supabase.co", publishableKey: "test", siteUrl: "https://branch.vercel.app" });
    m.enabled.mockReturnValue(true);
    m.pilot.mockReturnValue(true);
    m.headers.mockResolvedValue(new Headers({ host: "branch.vercel.app" }));
    m.allowed.mockImplementation((email) => email === "invited@example.test");
    m.create.mockReturnValue(client);
    m.getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
  });
  afterEach(() => vi.clearAllMocks());

  it("permits a new unauthenticated signup on the stable host", async () => {
    expect(await createSupabaseServerClient()).toBe(client);
  });
  it("rejects a different host before building the client", async () => {
    m.headers.mockResolvedValue(new Headers({ host: "old-deployment.vercel.app" }));
    expect(await createSupabaseServerClient()).toBeNull();
    expect(m.create).not.toHaveBeenCalled();
  });
  it("rejects an existing uninvited authenticated account", async () => {
    m.getUser.mockResolvedValue({ data: { user: { email: "other@example.test" } }, error: null });
    expect(await createSupabaseServerClient()).toBeNull();
  });
  it("accepts a verified invited user", async () => {
    m.getUser.mockResolvedValue({ data: { user: { email: "invited@example.test" } }, error: null });
    expect(await createSupabaseServerClient()).toBe(client);
  });
  it("fails closed on provider error", async () => {
    m.getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthApiError" } });
    expect(await createSupabaseServerClient()).toBeNull();
  });
});
