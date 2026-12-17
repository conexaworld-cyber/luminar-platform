import { describe, expect, it } from "vitest";
import {
  creditIdempotencyKeySchema,
  creditOperationKeySchema,
  reserveHubCreditsSchema,
  settleHubCreditReservationSchema
} from "../../src/lib/credit-ledger-contracts";

describe("credit ledger contracts", () => {
  it("accepts namespaced operation keys and stable idempotency keys", () => {
    expect(creditOperationKeySchema.safeParse("ai.image.generate").success).toBe(true);
    expect(creditIdempotencyKeySchema.safeParse("image-generation-0001").success).toBe(true);
  });

  it("rejects malformed operation and idempotency keys", () => {
    expect(creditOperationKeySchema.safeParse("AI Image").success).toBe(false);
    expect(creditIdempotencyKeySchema.safeParse("short").success).toBe(false);
    expect(creditIdempotencyKeySchema.safeParse("key with spaces").success).toBe(false);
    expect(creditIdempotencyKeySchema.safeParse("i".repeat(169)).success).toBe(true);
    expect(creditIdempotencyKeySchema.safeParse("i".repeat(170)).success).toBe(false);
  });

  it("requires positive integer credit reservations and bounded quantity", () => {
    const valid = {
      hub: "seller",
      operationKey: "ai.image.generate",
      idempotencyKey: "image-generation-0001",
      credits: 25,
      quantity: 1
    };
    expect(reserveHubCreditsSchema.safeParse(valid).success).toBe(true);
    expect(reserveHubCreditsSchema.safeParse({ ...valid, credits: 1.5 }).success).toBe(false);
    expect(reserveHubCreditsSchema.safeParse({ ...valid, credits: 0 }).success).toBe(false);
    expect(reserveHubCreditsSchema.safeParse({ ...valid, quantity: 10001 }).success).toBe(false);
  });

  it("rejects client-supplied workspace and balance authority", () => {
    expect(reserveHubCreditsSchema.safeParse({
      hub: "seller",
      operationKey: "ai.image.generate",
      idempotencyKey: "image-generation-0001",
      credits: 25,
      workspaceId: "00000000-0000-0000-0000-000000000001",
      balance: 999999
    }).success).toBe(false);
  });

  it("validates capture and release settlement outcomes", () => {
    expect(settleHubCreditReservationSchema.safeParse({
      hub: "seller",
      reservationId: "62000000-0000-4000-8000-000000000061",
      outcome: "capture",
      consumedCredits: 20
    }).success).toBe(true);
    expect(settleHubCreditReservationSchema.safeParse({
      hub: "seller",
      reservationId: "62000000-0000-4000-8000-000000000061",
      outcome: "release",
      consumedCredits: 2
    }).success).toBe(false);
  });
});
