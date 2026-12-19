import { describe, expect, it } from "vitest";
import {
  sellerMarketplaceListingInputSchema,
  sellerProductInputSchema,
  sellerProductUpdateInputSchema
} from "../../src/lib/seller-catalog-contracts";

describe("seller catalog product contracts", () => {
  it("accepts a minimal product and applies safe defaults", () => {
    expect(sellerProductInputSchema.parse({ title: "Produto teste" })).toMatchObject({
      title: "Produto teste", itemCondition: "new", status: "draft"
    });
  });

  it("rejects malformed GTIN and unknown fields", () => {
    expect(sellerProductInputSchema.safeParse({ title: "Produto teste", gtin: "123" }).success).toBe(false);
    expect(sellerProductInputSchema.safeParse({ title: "Produto teste", unexpected: true }).success).toBe(false);
  });



  it("accepts barcode and optional shipping dimensions within database integer bounds", () => {
    expect(sellerProductInputSchema.parse({
      title: "Camiseta básica",
      gtin: "7891234567895",
      weightGrams: 350,
      lengthMm: 250,
      widthMm: 180,
      heightMm: 40
    })).toMatchObject({
      gtin: "7891234567895",
      weightGrams: 350,
      lengthMm: 250,
      widthMm: 180,
      heightMm: 40
    });
  });

  it("accepts supported GTIN lengths and rejects invalid dimensions", () => {
    for (const gtin of ["12345678", "123456789012", "1234567890123", "12345678901234"]) {
      expect(sellerProductInputSchema.safeParse({ title: "Produto teste", gtin }).success).toBe(true);
    }
    expect(sellerProductInputSchema.safeParse({ title: "Produto teste", weightGrams: -1 }).success).toBe(false);
    expect(sellerProductInputSchema.safeParse({ title: "Produto teste", lengthMm: 1.5 }).success).toBe(false);
    expect(sellerProductInputSchema.safeParse({ title: "Produto teste", heightMm: 2_147_483_648 }).success).toBe(false);
  });

  it("requires at least one valid field for an update", () => {
    expect(sellerProductUpdateInputSchema.safeParse({}).success).toBe(false);
    expect(sellerProductUpdateInputSchema.safeParse({ title: "   " }).success).toBe(false);
    expect(sellerProductUpdateInputSchema.safeParse({ status: "active" }).success).toBe(true);
    expect(sellerProductUpdateInputSchema.parse({ status: "active" })).toEqual({ status: "active" });
    expect(sellerProductUpdateInputSchema.safeParse({ status: "unknown" }).success).toBe(false);
    expect(sellerProductUpdateInputSchema.safeParse({ title: "Produto", workspaceId: "spoof" }).success).toBe(false);
  });
});

describe("seller marketplace listing contract", () => {
  const validListing = {
    sellerProductId: "10000000-0000-4000-8000-000000000001",
    connectionId: "20000000-0000-4000-8000-000000000002",
    marketplaceKey: "shopee"
  };

  it("accepts a valid listing and applies the draft status", () => {
    expect(sellerMarketplaceListingInputSchema.parse(validListing)).toMatchObject({
      ...validListing, listingStatus: "draft"
    });
  });

  it("rejects marketplaces that are not in the supported catalog", () => {
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...validListing, marketplaceKey: "unsupported-marketplace"
    }).success).toBe(false);
  });

  it("requires price and currency together", () => {
    expect(sellerMarketplaceListingInputSchema.safeParse({ ...validListing, priceAmount: 19.9 }).success).toBe(false);
    expect(sellerMarketplaceListingInputSchema.safeParse({ ...validListing, currencyCode: "BRL" }).success).toBe(false);
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...validListing, priceAmount: 19.9, currencyCode: "BRL"
    }).success).toBe(true);
  });

  it("rejects invalid monetary, quantity and unknown values", () => {
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...validListing, priceAmount: -1, currencyCode: "BRL"
    }).success).toBe(false);
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...validListing, priceAmount: 19.999, currencyCode: "BRL"
    }).success).toBe(false);
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...validListing, availableQuantity: 1.2
    }).success).toBe(false);
    expect(sellerMarketplaceListingInputSchema.safeParse({
      ...validListing, externalSecret: "must-not-pass"
    }).success).toBe(false);
  });
});
