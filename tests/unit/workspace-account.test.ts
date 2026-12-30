import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authEnabled: vi.fn(),
  createClient: vi.fn(),
  hasCurrentLegalAcceptances: vi.fn(),
  getUser: vi.fn(),
  signOut: vi.fn(),
  redirect: vi.fn((path: string): never => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  })
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/supabase/config", () => ({ isAuthFeatureEnabled: mocks.authEnabled }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createClient }));
vi.mock("@/lib/legal/legal-documents", () => ({
  hasCurrentLegalAcceptances: mocks.hasCurrentLegalAcceptances
}));

import { getWorkspaceShellAccount } from "@/lib/supabase/workspace-account";
import AffiliateLayout from "@/app/affiliate/layout";
import SellerLayout from "@/app/seller/layout";

function configureSupabase() {
  const client = {
    auth: {
      getUser: mocks.getUser,
      signOut: mocks.signOut
    }
  };
  mocks.createClient.mockResolvedValue(client);
  return client;
}

describe("workspace account guard", () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authEnabled.mockReturnValue(false);
    mocks.createClient.mockResolvedValue(null);
    mocks.hasCurrentLegalAcceptances.mockResolvedValue(true);
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.redirect.mockImplementation((path: string) => {
      throw new Error(`NEXT_REDIRECT:${path}`);
    });
  });

  it("keeps preview workspaces public while real Auth is disabled", async () => {
    await expect(getWorkspaceShellAccount()).resolves.toBeNull();
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("returns a display label and opaque UI scope for a confirmed user with current legal acknowledgements", async () => {
    mocks.authEnabled.mockReturnValue(true);
    configureSupabase();
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: "synthetic-account-a",
          email: "seller@example.com",
          email_confirmed_at: "2026-12-18T12:00:00.000Z",
          user_metadata: { full_name: "  Conta Luminar  " }
        }
      },
      error: null
    });

    await expect(getWorkspaceShellAccount()).resolves.toEqual({
      displayName: "Conta Luminar", scopeKey: expect.stringMatching(/^[a-f0-9]{64}$/)
    });
    expect(mocks.hasCurrentLegalAcceptances).toHaveBeenCalledTimes(1);
    expect(mocks.signOut).not.toHaveBeenCalled();
  });

  it("uses the confirmed account email when no display name exists", async () => {
    mocks.authEnabled.mockReturnValue(true);
    configureSupabase();
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: "synthetic-account-a",
          email: "seller@example.com",
          email_confirmed_at: "2026-12-18T12:00:00.000Z",
          user_metadata: {}
        }
      },
      error: null
    });

    await expect(getWorkspaceShellAccount()).resolves.toEqual({
      displayName: "seller@example.com", scopeKey: expect.stringMatching(/^[a-f0-9]{64}$/)
    });
  });

  it("keeps scope stable for one account and separates identical display names", async () => {
    mocks.authEnabled.mockReturnValue(true);
    configureSupabase();
    const user = { id: "synthetic-account-a", email_confirmed_at: "2026-12-18T12:00:00.000Z", user_metadata: { full_name: "Same Name" } };
    mocks.getUser.mockResolvedValue({ data: { user }, error: null });
    const first = await getWorkspaceShellAccount();
    expect(first?.scopeKey).toMatch(/^[a-f0-9]{64}$/);
    expect(await getWorkspaceShellAccount()).toEqual(first);
    mocks.getUser.mockResolvedValue({ data: { user: { ...user,id:"synthetic-account-b" } }, error: null });
    const second = await getWorkspaceShellAccount();
    expect(second?.displayName).toBe(first?.displayName);
    expect(second?.scopeKey).not.toBe(first?.scopeKey);
  });

  it("keys both protected layout subtrees without exposing the account scope as display data", async () => {
    vi.stubGlobal("React",React);
    mocks.authEnabled.mockReturnValue(true);
    configureSupabase();
    const user = { id:"synthetic-account-a", email_confirmed_at:"2026-12-18T12:00:00.000Z",user_metadata:{full_name:"Same Name"} };
    mocks.getUser.mockResolvedValue({data:{user},error:null});
    for (const Layout of [AffiliateLayout,SellerLayout]) {
      mocks.getUser.mockResolvedValue({data:{user},error:null});
      const first = await Layout({children:null});
      mocks.getUser.mockResolvedValue({data:{user:{...user,id:"synthetic-account-b"}},error:null});
      const second = await Layout({children:null});
      expect(first.props.account).toEqual({displayName:"Same Name"});
      expect(second.props.account).toEqual(first.props.account);
      expect(first.key).toMatch(/^[a-f0-9]{64}$/);
      expect(second.key).not.toBe(first.key);
    }
  });

  it("clears an unconfirmed session locally and redirects to login", async () => {
    mocks.authEnabled.mockReturnValue(true);
    configureSupabase();
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: "synthetic-account-a",
          email: "seller@example.com",
          email_confirmed_at: null,
          user_metadata: {}
        }
      },
      error: null
    });

    await expect(getWorkspaceShellAccount()).rejects.toThrow(
      "NEXT_REDIRECT:/login?status=session-expired"
    );
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mocks.hasCurrentLegalAcceptances).not.toHaveBeenCalled();
  });

  it("redirects when the current legal versions have not been accepted", async () => {
    mocks.authEnabled.mockReturnValue(true);
    configureSupabase();
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: "synthetic-account-a",
          email: "seller@example.com",
          email_confirmed_at: "2026-12-18T12:00:00.000Z",
          user_metadata: {}
        }
      },
      error: null
    });
    mocks.hasCurrentLegalAcceptances.mockResolvedValue(false);

    await expect(getWorkspaceShellAccount()).rejects.toThrow("NEXT_REDIRECT:/legal/review");
  });

  it("fails closed if Supabase cannot validate the current user", async () => {
    mocks.authEnabled.mockReturnValue(true);
    configureSupabase();
    mocks.getUser.mockResolvedValue({
      data: { user: null },
      error: { message: "Auth provider unavailable" }
    });

    await expect(getWorkspaceShellAccount()).rejects.toThrow(
      "NEXT_REDIRECT:/login?auth=unavailable"
    );
    expect(mocks.hasCurrentLegalAcceptances).not.toHaveBeenCalled();
  });

  it("fails closed if the Supabase client cannot be created", async () => {
    mocks.authEnabled.mockReturnValue(true);
    mocks.createClient.mockResolvedValue(null);

    await expect(getWorkspaceShellAccount()).rejects.toThrow(
      "NEXT_REDIRECT:/login?auth=unavailable"
    );
  });
});
