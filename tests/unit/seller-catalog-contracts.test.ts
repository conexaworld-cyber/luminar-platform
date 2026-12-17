import { describe, expect, it } from "vitest";
import {
  sellerMarketplaceListingInputSchema,
  sellerProductInputSchema
} from "../../src/lib/seller-catalog-contracts";

const productIds = {
  sellerProductId: "20000000-0000-4000-8000-000000000001",
  connectionId: "10000000-0000-4000-8000-000000000001"
};

describe("sellerProductInputSchema", () => {
  it("normalizes canonical product text and applies safe defaults", () => {
    const result = sellerProductInputSchema.parse({
      title: "  Câmera compacta  ",
      sku: "  CAM-001  ",
      gtin: "7891234567895"
    });

    expect(result.title).toBe("Câmera compacta");
    expect(result.sku).toBe("CAM-001");
    expect(result.itemCondition).toBe("new");
    expect(result.status).toBe("draft");
  });

  it("accepts optional physical dimensions and supported conditions", () => {
    const result = sellerProductInputSchema.parse({
      title: "Produto usado",
      itemCondition: "used",
      weightGrams: 850,
      lengthMm: 210,
      widthMm: 130,
      heightMm: 70
    });

    expect(result.itemCondition).toBe("used");
    expect(result.weightGrams).toBe(850);
  });

  it("rejects malformed GTIN values", () => {
    expect(sellerProductInputSchema.safeParse({
      title: "Produto",
      gtin: "12345"
    }).success).toBe(false);
  });

  it("rejects unknown fields instead of silently accepting client payloads", () => {
    expect(sellerProductInputSchema.safeParse({
      title: "Produto",
      workspaceId: "caller-controlled"
    }).success).toBe(false);
  });
});

describe("sellerMarketplaceListingInputSchema", () => {
  it("accepts a marketplace listing with a matching price and currency pair", () => {
    const result = sellerMarketplaceListingInputSchema.parse({
      ...productIds,
      marketplaceKey: "shopee",
      externalListingId: "  123456789  ",
      listingStatus: "published",
      priceAmount: 99.9,
      currencyCode: "BRL",
      availableQuantity: 12
    });

    expect(result.externalListingId).toBe("123456789");
    expect(result.marketplaceKey).toBe("shopee");
    expect(result.priceAmount).toBe(99.9);
  });

  it("allows unknown price and currency to remain unset together", () => {
    const result = sellerMarketplaceListingInputSchema.parse({
      ...productIds,
      marketplaceKey: "amazon"
    });

    expect(result.priceAmount).toBeUndefined();
    expect(result.currencyCode).toBeUndefined();
    expect(result.listingStatus).toBe("draft");
  });

  it("rejects a price without a currency", () => {
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...productIds,
      marketplaceKey: "shopee",
      priceAmount: 25
    }).success).toBe(false);
  });

  it("rejects a currency without a price", () => {
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...productIds,
      marketplaceKey: "shopee",
      currencyCode: "BRL"
    }).success).toBe(false);
  });

  it("rejects marketplaces outside the configured Luminar catalog", () => {
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...productIds,
      marketplaceKey: "facebook-marketplace"
    }).success).toBe(false);
  });

  it("rejects negative stock and malformed currency codes", () => {
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...productIds,
      marketplaceKey: "mercado-livre",
      availableQuantity: -1
    }).success).toBe(false);

    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...productIds,
      marketplaceKey: "mercado-livre",
      priceAmount: 20,
      currencyCode: "brl"
    }).success).toBe(false);

    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...productIds,
      marketplaceKey: "mercado-livre",
      priceAmount: 20.125,
      currencyCode: "BRL"
    }).success).toBe(false);
  });

  it("rejects non-UUID product and connection references", () => {
    expect(sellerMarketplaceListingInputSchema.safeParse({
      sellerProductId: "product-1",
      connectionId: "connection-1",
      marketplaceKey: "shopee"
    }).success).toBe(false);
  });
});
