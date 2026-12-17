import { describe, expect, it } from "vitest";
import { filterSellerCatalogItems, type SellerCatalogItem } from "../../src/lib/seller-catalog";

const items: SellerCatalogItem[] = [
  { id: "1", title: "Camiseta básica", sku: "CAM-001", marketplaceId: "shopee", status: "active" },
  { id: "2", title: "Fone sem fio", sku: "AUD-002", marketplaceId: "amazon", status: "inactive" },
  { id: "3", title: "Camiseta premium", sku: "CAM-003", marketplaceId: "mercado-livre", status: "inactive" }
];

describe("filterSellerCatalogItems", () => {
  it("returns all products when no filters are active", () => {
    expect(filterSellerCatalogItems(items, { query: "", marketplaceId: "all", status: "all" })).toHaveLength(3);
  });

  it("searches by product title or SKU without case sensitivity", () => {
    const result = filterSellerCatalogItems(items, { query: "cam-00", marketplaceId: "all", status: "all" });
    expect(result.map((item) => item.id)).toEqual(["1", "3"]);
  });

  it("combines marketplace and status filters", () => {
    const result = filterSellerCatalogItems(items, { query: "", marketplaceId: "mercado-livre", status: "inactive" });
    expect(result.map((item) => item.id)).toEqual(["3"]);
  });

  it("trims search terms and returns no matches when none exist", () => {
    const result = filterSellerCatalogItems(items, { query: "  produto inexistente ", marketplaceId: "all", status: "all" });
    expect(result).toEqual([]);
  });
});
