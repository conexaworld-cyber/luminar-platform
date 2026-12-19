import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseAdminClient: vi.fn(),
  rpc: vi.fn()
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: mocks.createSupabaseAdminClient
}));

import {
  deleteMarketplaceCredential,
  readMarketplaceCredential,
  storeMarketplaceCredential
} from "@/lib/integrations/credential-vault";

const ids = {
  workspaceId: "10000000-0000-4000-8000-000000000001",
  connectionId: "20000000-0000-4000-8000-000000000002"
};

describe("Supabase Vault marketplace credential access", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("stores credentials only through the trusted Vault RPC", async () => {
    mocks.rpc.mockResolvedValue({ data: "2", error: null });
    mocks.createSupabaseAdminClient.mockReturnValue({ rpc: mocks.rpc });

    const result = await storeMarketplaceCredential({
      ...ids,
      marketplaceKey: "shopee",
      credentials: { access_token: "opaque-access-token", refresh_token: "opaque-refresh-token" }
    });

    expect(result).toEqual({ status: "stored", credentialVersion: 2 });
    expect(mocks.rpc).toHaveBeenCalledWith("store_marketplace_credential", {
      p_workspace_id: ids.workspaceId,
      p_connection_id: ids.connectionId,
      p_marketplace_key: "shopee",
      p_credentials: { access_token: "opaque-access-token", refresh_token: "opaque-refresh-token" }
    });
  });

  it("rejects invalid metadata and oversized payloads before database access", async () => {
    mocks.createSupabaseAdminClient.mockReturnValue({ rpc: mocks.rpc });

    await expect(storeMarketplaceCredential({
      ...ids,
      marketplaceKey: "unknown-market",
      credentials: { access_token: "secret" }
    })).rejects.toThrow("Marketplace credential metadata is invalid.");

    await expect(storeMarketplaceCredential({
      ...ids,
      marketplaceKey: "shopee",
      credentials: { oversized: "x".repeat(66_000) }
    })).rejects.toThrow("Marketplace credential metadata is invalid.");

    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("fails closed when the trusted database client is unavailable", async () => {
    mocks.createSupabaseAdminClient.mockReturnValue(null);

    await expect(storeMarketplaceCredential({
      ...ids,
      marketplaceKey: "shopee",
      credentials: { access_token: "secret" }
    })).rejects.toThrow("Trusted database access is unavailable.");
  });

  it("returns decrypted credentials only from the server Vault RPC", async () => {
    const credentials = { access_token: "opaque-access-token", refresh_token: "opaque-refresh-token" };
    mocks.rpc.mockResolvedValue({
      data: {
        workspace_id: ids.workspaceId,
        connection_id: ids.connectionId,
        marketplace_key: "shopee",
        credential_version: "3",
        credentials
      },
      error: null
    });
    mocks.createSupabaseAdminClient.mockReturnValue({ rpc: mocks.rpc });

    const result = await readMarketplaceCredential(ids);

    expect(result).toEqual(credentials);
    expect(mocks.rpc).toHaveBeenCalledWith("get_marketplace_credential", {
      p_workspace_id: ids.workspaceId,
      p_connection_id: ids.connectionId
    });
  });

  it("returns null when the connection has no stored Vault secret", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    mocks.createSupabaseAdminClient.mockReturnValue({ rpc: mocks.rpc });

    await expect(readMarketplaceCredential(ids)).resolves.toBeNull();
  });

  it("deletes the Vault secret through its server-only RPC", async () => {
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.createSupabaseAdminClient.mockReturnValue({ rpc: mocks.rpc });

    await expect(deleteMarketplaceCredential(ids)).resolves.toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("delete_marketplace_credential", {
      p_workspace_id: ids.workspaceId,
      p_connection_id: ids.connectionId
    });
  });
});
