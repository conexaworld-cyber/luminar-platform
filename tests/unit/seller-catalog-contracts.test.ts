import { describe, expect, it } from "vitest";
import { sellerProductInputSchema, sellerProductUpdateInputSchema } from "../../src/lib/seller-catalog-contracts";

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

  it("requires at least one valid field for an update", () => {
    expect(sellerProductUpdateInputSchema.safeParse({}).success).toBe(false);
    expect(sellerProductUpdateInputSchema.safeParse({ title: "   " }).success).toBe(false);
    expect(sellerProductUpdateInputSchema.safeParse({ status: "active" }).success).toBe(true);
    expect(sellerProductUpdateInputSchema.parse({ status: "active" })).toEqual({ status: "active" });
    expect(sellerProductUpdateInputSchema.safeParse({ status: "unknown" }).success).toBe(false);
  });
});
