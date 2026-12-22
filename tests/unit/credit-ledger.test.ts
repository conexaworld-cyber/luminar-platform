import { describe, expect, it } from "vitest";
import {
  creditIdempotencyKeySchema,
  creditOperationKeySchema,
  reserveHubCreditsSchema
} from "../../src/lib/credit-ledger-contracts";

describe("credit ledger contracts", () => {
  it("accepts server-priced action and idempotency keys without client pricing", () => {
    expect(creditOperationKeySchema.safeParse("affiliate.shopee.image.generate").success).toBe(true);
    expect(creditIdempotencyKeySchema.safeParse("image-generation-0001").success).toBe(true);
    expect(reserveHubCreditsSchema.safeParse({
      hub: "affiliate",
      actionKey: "affiliate.shopee.image.generate",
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
      hub: "affiliate",
      actionKey: "affiliate.shopee.image.generate",
      idempotencyKey: "image-generation-0001",
      credits: 1,
      workspaceId: "00000000-0000-0000-0000-000000000001",
      quantity: 10000,
      balance: 999999
    }).success).toBe(false);
  });

  it.each([
    ["seller","affiliate.shopee.image.generate"],
    ["seller","seller.shopee.image.generate"],
    ["affiliate","affiliate.shopee.garimpo.search"],
    ["affiliate","affiliate.shopee.garimpo.export"],
    ["affiliate","affiliate.image.generate"],
    ["affiliate","affiliate.amazon.image.generate"],
    ["affiliate","affiliate.tiktok.video.minimax.generate"]
  ])("blocks reservations for %s / %s", (hub,actionKey) => {
    expect(reserveHubCreditsSchema.safeParse({hub,actionKey,idempotencyKey:"request-0001"}).success).toBe(false);
  });

  it.each(["grok_lite","minimax"])("supports priced Shopee affiliate video generation via %s", provider => {
    expect(creditOperationKeySchema.safeParse("affiliate.shopee.video."+provider+".generate").success).toBe(true);
  });
});
