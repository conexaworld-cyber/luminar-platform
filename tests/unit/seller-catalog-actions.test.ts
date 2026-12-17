import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSellerCatalogAccess: vi.fn(),
  getSellerCatalogWorkspaceOptions: vi.fn(),
  cookieSet: vi.fn()
}));

vi.mock("@/lib/seller-catalog-access", () => ({
  getSellerCatalogAccess: mocks.getSellerCatalogAccess,
  getSellerCatalogWorkspaceOptions: mocks.getSellerCatalogWorkspaceOptions,
  SELLER_WORKSPACE_COOKIE: "luminar_seller_workspace"
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ set: mocks.cookieSet }))
}));

import {
  createSellerProduct,
  listSellerProducts,
  selectSellerWorkspace,
  updateSellerProduct
} from "@/app/actions/seller-catalog";

const workspaceId = "10000000-0000-4000-8000-000000000001";
const productId = "20000000-0000-4000-8000-000000000002";

function ready(role: "owner" | "admin" | "member" | "analyst" = "member") {
  const rpc = vi.fn();
  const query = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({ data: [{ id: productId }], error: null })
  };
  mocks.getSellerCatalogAccess.mockResolvedValue({
    status: "ready",
    userId: "30000000-0000-4000-8000-000000000003",
    workspaceId,
    role,
    client: { rpc, from: vi.fn(() => query) }
  });
  return { rpc, query };
}

describe("Seller catalog server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects malformed create payloads before resolving privileged access", async () => {
    const result = await createSellerProduct({ title: " " });

    expect(result).toEqual({ status: "error", message: "Revise os dados do produto antes de salvar." });
    expect(mocks.getSellerCatalogAccess).not.toHaveBeenCalled();
  });

  it("keeps analyst membership read-only before calling the database", async () => {
    const { rpc } = ready("analyst");

    const result = await createSellerProduct({ title: "Produto válido" });

    expect(result).toEqual({ status: "error", message: "Seu perfil tem permissão somente para leitura." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("derives workspace from server access and sends only the validated product contract", async () => {
    const { rpc } = ready();
    rpc.mockResolvedValue({ data: productId, error: null });

    const result = await createSellerProduct({
      title: "Produto válido",
      sku: "SKU-1",
      description: null,
      weightGrams: 250
    });

    expect(result).toEqual({ status: "success", data: { id: productId } });
    expect(rpc).toHaveBeenCalledWith("create_seller_product", {
      p_workspace_id: workspaceId,
      p_product: {
        title: "Produto válido",
        description: null,
        sku: "SKU-1",
        brand: null,
        gtin: null,
        categoryName: null,
        itemCondition: "new",
        status: "draft",
        weightGrams: 250,
        lengthMm: null,
        widthMm: null,
        heightMm: null
      }
    });
  });

  it("rejects client-supplied workspace fields and invalid product identifiers", async () => {
    const spoofed = await updateSellerProduct({
      productId,
      changes: { title: "Alterado", workspaceId }
    });
    const invalidId = await updateSellerProduct({
      productId: "not-a-uuid",
      changes: { title: "Alterado" }
    });

    expect(spoofed.status).toBe("error");
    expect(invalidId.status).toBe("error");
    expect(mocks.getSellerCatalogAccess).not.toHaveBeenCalled();
  });

  it("maps a validated partial update to the explicit-workspace RPC", async () => {
    const { rpc } = ready();
    rpc.mockResolvedValue({ data: productId, error: null });

    const result = await updateSellerProduct({
      productId,
      changes: { title: "Novo título", weightGrams: null, status: "active" }
    });

    expect(result).toEqual({ status: "success", data: { id: productId } });
    expect(rpc).toHaveBeenCalledWith("update_seller_product", {
      p_workspace_id: workspaceId,
      p_product_id: productId,
      p_changes: { title: "Novo título", status: "active", weightGrams: null }
    });
  });

  it("scopes catalog reads to the server-selected workspace", async () => {
    const { query } = ready();

    const result = await listSellerProducts();

    expect(result).toEqual({ status: "success", data: [{ id: productId }] });
    expect(query.eq).toHaveBeenCalledWith("workspace_id", workspaceId);
    expect(query.limit).toHaveBeenCalledWith(500);
  });

  it("validates workspace selection before writing the HttpOnly cookie", async () => {
    ready();
    mocks.getSellerCatalogAccess.mockResolvedValue({
      status: "ready",
      userId: "30000000-0000-4000-8000-000000000003",
      workspaceId,
      role: "member",
      client: {}
    });

    const result = await selectSellerWorkspace({ workspaceId });

    expect(result).toEqual({ status: "success", data: { workspaceId } });
    expect(mocks.cookieSet).toHaveBeenCalledWith("luminar_seller_workspace", workspaceId, expect.objectContaining({
      httpOnly: true,
      sameSite: "lax",
      path: "/"
    }));
  });
});
