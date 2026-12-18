import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authEnabled: vi.fn(),
  createClient: vi.fn(),
  signOut: vi.fn(),
  redirect: vi.fn((path: string): never => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  })
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/supabase/config", () => ({ isAuthFeatureEnabled: mocks.authEnabled }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createClient }));

import { signOutAccount } from "@/app/actions/auth-session";

describe("sign out server action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authEnabled.mockReturnValue(false);
    mocks.createClient.mockResolvedValue({
      auth: { signOut: mocks.signOut }
    });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.redirect.mockImplementation((path: string) => {
      throw new Error(`NEXT_REDIRECT:${path}`);
    });
  });

  it("does not access Supabase while Auth is disabled", async () => {
    await expect(signOutAccount()).rejects.toThrow("NEXT_REDIRECT:/login?auth=disabled");
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("ends only the current browser session and confirms sign out", async () => {
    mocks.authEnabled.mockReturnValue(true);

    await expect(signOutAccount()).rejects.toThrow("NEXT_REDIRECT:/login?status=signed-out");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("does not report a successful sign out when the provider rejects it", async () => {
    mocks.authEnabled.mockReturnValue(true);
    mocks.signOut.mockResolvedValue({ error: { message: "Provider error" } });

    await expect(signOutAccount()).rejects.toThrow("NEXT_REDIRECT:/login?auth=signout-failed");
  });

  it("fails safely if the Supabase client is unavailable", async () => {
    mocks.authEnabled.mockReturnValue(true);
    mocks.createClient.mockResolvedValue(null);

    await expect(signOutAccount()).rejects.toThrow("NEXT_REDIRECT:/login?auth=unavailable");
  });
});
