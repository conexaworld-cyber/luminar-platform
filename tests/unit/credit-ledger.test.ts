import { describe, expect, it } from "vitest";
import {
  creditIdempotencyKeySchema,
  creditOperationKeySchema,
  reserveHubCreditsSchema
} from "../../src/lib/credit-ledger-contracts";

describe("credit ledger contracts", () => {
  it("accepts server-priced action and idempotency keys without client pricing", () => {
    expect(creditOperationKeySchema.safeParse("affiliate.shopee.garimpo.search").success).toBe(true);
    expect(creditIdempotencyKeySchema.safeParse("image-generation-0001").success).toBe(true);
    expect(reserveHubCreditsSchema.safeParse({
      hub: "affiliate",
      actionKey: "affiliate.shopee.garimpo.search",
      idempotencyKey: "image-generation-0001"
    }).success).toBe(true);
  });

  it("rejects malformed action keys and invalid idempotency keys", () => {
    expect(creditOperationKeySchema.safeParse("AI Image").success).toBe(false);
    expect(creditOperationKeySchema.safeParse("ab").success).toBe(false);
    expect(creditIdempotencyKeySchema.safeParse("short").success).toBe(false);
    expect(creditIdempotencyKeySchema.safeParse("key with spaces").success).toBe(false);
    expect(creditIdempotencyKeySchema.safeParse("a".repeat(129)).success).toBe(false);
  });

  it("rejects client-supplied cost, workspace, quantity and balance authority", () => {
    expect(reserveHubCreditsSchema.safeParse({
      hub: "seller",
      actionKey: "ai.image.generate",
      idempotencyKey: "image-generation-0001",
      credits: 1,
      workspaceId: "00000000-0000-0000-0000-000000000001",
      quantity: 10000,
      balance: 999999
    }).success).toBe(false);
  });

  it("allows only the established hub keys", () => {
    expect(reserveHubCreditsSchema.safeParse({
      hub: "seller",
      actionKey: "ai.image.generate",
      idempotencyKey: "image-generation-0001"
    }).success).toBe(true);
    expect(reserveHubCreditsSchema.safeParse({
      hub: "seller-plus",
      actionKey: "ai.image.generate",
      idempotencyKey: "image-generation-0001"
    }).success).toBe(false);
  });
});
