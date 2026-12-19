import { describe, expect, it } from "vitest";
import {
  canRoleUseMarketplaceOperation,
  marketplaceCapabilityInputSchema,
  marketplaceCapabilityKeySchema
} from "../../src/lib/marketplace-access-contracts";

describe("marketplace capability contracts", () => {
  it("accepts namespaced lowercase connector capability keys", () => {
    expect(marketplaceCapabilityKeySchema.safeParse("seller.catalog.publish").success).toBe(true);
    expect(marketplaceCapabilityKeySchema.safeParse("affiliate.products.discover").success).toBe(true);
  });

  it("rejects empty, uppercase, whitespace and oversized keys", () => {
    expect(marketplaceCapabilityKeySchema.safeParse("").success).toBe(false);
    expect(marketplaceCapabilityKeySchema.safeParse("Seller.Catalog.Publish").success).toBe(false);
    expect(marketplaceCapabilityKeySchema.safeParse("seller catalog publish").success).toBe(false);
    expect(marketplaceCapabilityKeySchema.safeParse("seller." + "x".repeat(110)).success).toBe(false);
  });

  it("requires a supported hub, UUID connection and exact capability", () => {
    expect(marketplaceCapabilityInputSchema.safeParse({
      hub: "seller",
      connectionId: "53000000-0000-4000-8000-000000000051",
      capabilityKey: "seller.catalog.publish",
      operation: "write"
    }).success).toBe(true);
    expect(marketplaceCapabilityInputSchema.safeParse({
      hub: "both",
      connectionId: "not-a-uuid",
      capabilityKey: "seller.catalog.publish",
      operation: "write"
    }).success).toBe(false);
  });

  it("rejects client-provided workspace context", () => {
    expect(marketplaceCapabilityInputSchema.safeParse({
      hub: "seller",
      connectionId: "53000000-0000-4000-8000-000000000051",
      capabilityKey: "seller.catalog.publish",
      operation: "write",
      workspaceId: "00000000-0000-0000-0000-000000000001"
    }).success).toBe(false);
  });

  it("keeps analyst memberships read-only for marketplace capabilities", () => {
    expect(canRoleUseMarketplaceOperation("analyst", "read")).toBe(true);
    expect(canRoleUseMarketplaceOperation("analyst", "write")).toBe(false);
    expect(canRoleUseMarketplaceOperation("member", "write")).toBe(true);
  });
});
