import { describe, expect, it } from "vitest";
import {
  getMarketplace,
  getMarketplaceIntegration,
  getMarketplacesForHub,
  getMarketplacesWithAffiliateCreative,
  isMarketplaceAvailableForHub,
  MARKETPLACES
} from "../../src/lib/marketplaces";

const NON_SHOPEE_IDS = ["mercado-livre", "amazon", "shein", "aliexpress"] as const;

describe("marketplace catalog", () => {
  it("contains the five planned marketplaces", () => {
    expect(MARKETPLACES).toHaveLength(5);
  });

  it("finds a marketplace by stable id", () => {
    expect(getMarketplace("shopee")?.name).toBe("Shopee");
    expect(getMarketplace("unknown")).toBeUndefined();
  });

  it("exposes the five planned cards in both hubs", () => {
    expect(getMarketplacesForHub("seller")).toHaveLength(5);
    expect(getMarketplacesForHub("affiliate")).toHaveLength(5);
  });

  it("keeps Shopee as the only marketplace enabled for the first release", () => {
    expect(isMarketplaceAvailableForHub("shopee", "seller")).toBe(true);
    expect(isMarketplaceAvailableForHub("shopee", "affiliate")).toBe(true);

    for (const id of NON_SHOPEE_IDS) {
      expect(isMarketplaceAvailableForHub(id, "seller")).toBe(false);
      expect(isMarketplaceAvailableForHub(id, "affiliate")).toBe(false);
      expect(getMarketplaceIntegration(id, "seller")?.label).toBe("Em breve");
      expect(getMarketplaceIntegration(id, "affiliate")?.label).toBe("Em breve");
    }
  });

  it("keeps Seller API readiness distinct from Affiliate API readiness", () => {
    expect(getMarketplaceIntegration("shopee", "seller")).toMatchObject({
      launchAccess: "launch",
      state: "not_connected",
      label: "API Seller pendente"
    });
    expect(getMarketplaceIntegration("shopee", "affiliate")).toMatchObject({
      launchAccess: "launch",
      state: "in_validation",
      label: "API oficial em validação"
    });
  });

  it("limits affiliate creative generation to Shopee in the first release", () => {
    expect(getMarketplacesWithAffiliateCreative().map(({ id }) => id)).toEqual(["shopee"]);
  });

  it("does not mark any Shopee integration as live before real API validation", () => {
    expect(getMarketplaceIntegration("shopee", "seller")?.state).not.toBe("connected");
    expect(getMarketplaceIntegration("shopee", "affiliate")?.state).not.toBe("connected");
  });
});
