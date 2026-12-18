import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSellerCatalogAccess: vi.fn()
}));

vi.mock("@/lib/seller-catalog-access", () => ({
  getSellerCatalogAccess: mocks.getSellerCatalogAccess
}));

import { GET } from "@/app/api/seller/products/export/route";

const workspaceId = "10000000-0000-4000-8000-000000000001";

const product = {
  title: "Camiseta básica",
  description: "Algodão",
  sku: "CAM-001",
  brand: "Luminar",
  gtin: "7891234567895",
  category_name: "Vestuário",
  item_condition: "new",
  status: "active",
  weight_grams: 220,
  length_mm: 300,
  width_mm: 250,
  height_mm: 20,
  created_at: "2026-12-18T10:00:00.000Z",
  updated_at: "2026-12-18T11:00:00.000Z"
};

function prepareAccess(
  rangeResult: (start: number, end: number) => {
    data: typeof product[] | null;
    error: unknown | null;
  }
) {
  const range = vi.fn(async (start: number, end: number) => rangeResult(start, end));
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    order: vi.fn(() => query),
    range
  };
  const from = vi.fn(() => query);
  mocks.getSellerCatalogAccess.mockResolvedValue({
    status: "ready",
    userId: "20000000-0000-4000-8000-000000000002",
    workspaceId,
    role: "member",
    client: { from }
  });
  return { from, query, range };
}

describe("GET /api/seller/products/export", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exports only the selected workspace as a no-store CSV attachment", async () => {
    const { from, query, range } = prepareAccess(() => ({
      data: [product],
      error: null
    }));

    const response = await GET();
    const bytes = new Uint8Array(await response.arrayBuffer());
    const csv = new TextDecoder().decode(bytes.slice(3));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv).toContain("Camiseta básica");
    expect(csv).toContain("CAM-001");
    expect(from).toHaveBeenCalledWith("seller_products");
    expect(query.eq).toHaveBeenCalledWith("workspace_id", workspaceId);
    expect(query.order).toHaveBeenCalledWith("id", { ascending: true });
    expect(range).toHaveBeenCalledWith(0, 499);
  });

  it("paginates large catalogs without dropping later pages", async () => {
    const laterProduct = { ...product, title: "Produto da segunda página", sku: "PAGE-501" };
    const { range } = prepareAccess((start) => ({
      data: start === 0
        ? Array.from({ length: 500 }, (_, index) => ({ ...product, sku: `SKU-${index}` }))
        : [laterProduct],
      error: null
    }));

    const response = await GET();
    const csv = await response.text();

    expect(response.status).toBe(200);
    expect(csv).toContain("Produto da segunda página");
    expect(csv).toContain("PAGE-501");
    expect(range).toHaveBeenCalledTimes(2);
    expect(range).toHaveBeenLastCalledWith(500, 999);
  });

  it("fails closed when authentication or workspace authorization is unavailable", async () => {
    mocks.getSellerCatalogAccess.mockResolvedValue({ status: "disabled" });

    const response = await GET();

    expect(response.status).toBe(403);
    expect(response.headers.get("content-disposition")).toBeNull();
  });

  it("returns a service error instead of a partial file when a page read fails", async () => {
    const { range } = prepareAccess(() => ({
      data: null,
      error: { code: "08006" }
    }));

    const response = await GET();

    expect(response.status).toBe(503);
    expect(response.headers.get("content-disposition")).toBeNull();
    expect(range).toHaveBeenCalledTimes(1);
  });

  it("rejects rows that do not match the catalog export contract", async () => {
    prepareAccess(() => ({
      data: [{ ...product, status: "unexpected-status" }],
      error: null
    }));

    const response = await GET();

    expect(response.status).toBe(503);
    expect(response.headers.get("content-disposition")).toBeNull();
  });

  it("rejects catalogs above the 5,000-product export limit", async () => {
    const { range } = prepareAccess((start) => ({
      data: start === 5_000
        ? [product]
        : Array.from({ length: 500 }, (_, index) => ({ ...product, sku: `SKU-${start + index}` })),
      error: null
    }));

    const response = await GET();
    const message = await response.text();

    expect(response.status).toBe(413);
    expect(message).toContain("5.000 produtos");
    expect(response.headers.get("content-disposition")).toBeNull();
    expect(range).toHaveBeenCalledTimes(11);
  });
});
