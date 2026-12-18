import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSellerCatalogAccess: vi.fn()
}));

vi.mock("@/lib/seller-catalog-access", () => ({
  getSellerCatalogAccess: mocks.getSellerCatalogAccess
}));

import { getSellerProductDetails } from "@/app/actions/seller-catalog";

const workspaceId = "10000000-0000-4000-8000-000000000001";
const productId = "20000000-0000-4000-8000-000000000002";
const connectionId = "30000000-0000-4000-8000-000000000003";

const product = {
  id: productId,
  title: "Camiseta de algodão",
  description: "Camiseta básica",
  sku: "CAM-001",
  brand: "Luminar Basics",
  gtin: "7891234567895",
  category_name: "Vestuário",
  item_condition: "new",
  status: "active",
  weight_grams: 220,
  length_mm: 300,
  width_mm: 250,
  height_mm: 20,
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-02T10:00:00.000Z"
};

const listing = {
  id: "40000000-0000-4000-8000-000000000004",
  connection_id: connectionId,
  external_product_id: "external-product-1",
  external_listing_id: "external-listing-1",
  listing_title_override: null,
  listing_description_override: null,
  listing_status: "published",
  price_amount: "79.90",
  currency_code: "BRL",
  available_quantity: 12,
  last_synced_at: "2026-12-02T11:00:00.000Z",
  last_sync_status: "succeeded",
  last_sync_error_code: null,
  updated_at: "2026-12-02T11:00:00.000Z"
};

const connection = {
  id: connectionId,
  marketplace_key: "shopee",
  display_label: "Loja principal",
  status: "active"
};

function prepareAccess(options: {
  role?: "owner" | "admin" | "member" | "analyst";
  productResult?: { data: typeof product | null; error: unknown | null };
  listingsResult?: { data: typeof listing[] | null; error: unknown | null };
  connectionsResult?: { data: typeof connection[] | null; error: unknown | null };
} = {}) {
  const results = {
    seller_products: options.productResult ?? { data: product, error: null },
    seller_marketplace_listings: options.listingsResult ?? { data: [listing], error: null },
    marketplace_connections: options.connectionsResult ?? { data: [connection], error: null }
  };
  const queries: Record<string, {
    select: ReturnType<typeof vi.fn>;
    eq: ReturnType<typeof vi.fn>;
    in: ReturnType<typeof vi.fn>;
    order: ReturnType<typeof vi.fn>;
    limit: ReturnType<typeof vi.fn>;
    maybeSingle: ReturnType<typeof vi.fn>;
  }> = {};

  const from = vi.fn((table: string) => {
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn(() => query),
      in: vi.fn(() => query),
      order: vi.fn(() => query),
      limit: vi.fn(() => query),
      maybeSingle: vi.fn(async () => results[table as keyof typeof results]),
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve(results[table as keyof typeof results]).then(resolve)
    };
    queries[table] = query;
    return query;
  });

  mocks.getSellerCatalogAccess.mockResolvedValue({
    status: "ready",
    userId: "50000000-0000-4000-8000-000000000005",
    workspaceId,
    role: options.role ?? "member",
    client: { from }
  });

  return { from, queries };
}

describe("getSellerProductDetails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects invalid product IDs before resolving workspace access", async () => {
    const result = await getSellerProductDetails({ productId: "not-a-uuid" });

    expect(result).toEqual({
      status: "error",
      message: "Identificador do produto inválido."
    });
    expect(mocks.getSellerCatalogAccess).not.toHaveBeenCalled();
  });

  it("returns the product and its listings enriched only with safe connection metadata", async () => {
    const { queries } = prepareAccess({ role: "analyst" });

    const result = await getSellerProductDetails({ productId });

    expect(result).toEqual({
      status: "success",
      data: {
        product,
        listings: [{
          ...listing,
          connection
        }]
      }
    });
    expect(queries.seller_products.eq).toHaveBeenCalledWith("workspace_id", workspaceId);
    expect(queries.seller_products.eq).toHaveBeenCalledWith("id", productId);
    expect(queries.seller_marketplace_listings.eq).toHaveBeenCalledWith("workspace_id", workspaceId);
    expect(queries.seller_marketplace_listings.eq).toHaveBeenCalledWith("seller_product_id", productId);
    expect(queries.marketplace_connections.eq).toHaveBeenCalledWith("workspace_id", workspaceId);
    expect(queries.marketplace_connections.in).toHaveBeenCalledWith("id", [connectionId]);
  });

  it("does not query listings when the product does not belong to the selected workspace", async () => {
    const { from } = prepareAccess({
      productResult: { data: null, error: null }
    });

    const result = await getSellerProductDetails({ productId });

    expect(result).toEqual({
      status: "error",
      message: "Produto não encontrado neste workspace."
    });
    expect(from).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith("seller_products");
  });

  it("fails closed when listing or connection reads fail", async () => {
    const listingFailure = prepareAccess({
      listingsResult: { data: null, error: { code: "08006" } }
    });
    const failedListings = await getSellerProductDetails({ productId });
    expect(failedListings).toEqual({
      status: "error",
      message: "Não foi possível consultar os anúncios deste produto."
    });
    expect(listingFailure.from).toHaveBeenCalledTimes(2);

    vi.clearAllMocks();
    const connectionFailure = prepareAccess({
      connectionsResult: { data: null, error: { code: "08006" } }
    });
    const failedConnections = await getSellerProductDetails({ productId });
    expect(failedConnections).toEqual({
      status: "error",
      message: "Não foi possível consultar os canais deste produto."
    });
    expect(connectionFailure.from).toHaveBeenCalledTimes(3);
  });
});
