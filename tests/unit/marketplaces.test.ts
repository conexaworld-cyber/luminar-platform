import { describe, expect, it } from "vitest";
import {
  getMarketplace,
  getMarketplaceIntegration,
  getMarketplacesForHub,
  getMarketplacesWithAffiliateCreative,
  MARKETPLACES
} from "../../src/lib/marketplaces";

describe("marketplace catalog", () => {
  it("contains the five planned marketplaces", () => {
    expect(MARKETPLACES).toHaveLength(5);
  });

  it("finds a marketplace by stable id", () => {
    expect(getMarketplace("shopee")?.name).toBe("Shopee");
    expect(getMarketplace("unknown")).toBeUndefined();
  });

  it("exposes the planned catalog to both hubs without assuming API parity", () => {
    expect(getMarketplacesForHub("seller")).toHaveLength(5);
    expect(getMarketplacesForHub("affiliate")).toHaveLength(5);
  });

  it("limits initial affiliate creative generation to Shopee", () => {
    expect(getMarketplacesWithAffiliateCreative().map(({ id }) => id)).toEqual(["shopee"]);
  });

  it("keeps Seller integration readiness independent from Affiliate readiness", () => {
    expect(MARKETPLACES.every((item) => item.seller.state === "not_connected")).toBe(true);
    expect(getMarketplaceIntegration("shopee", "seller")?.state).toBe("not_connected");
    expect(getMarketplaceIntegration("shopee", "affiliate")?.state).toBe("in_validation");
  });

  it("records the different Affiliate paths and availability for Brazil", () => {
    expect(getMarketplaceIntegration("shopee", "affiliate")).toMatchObject({
      state: "in_validation",
      mode: "official_api"
    });
    expect(getMarketplaceIntegration("amazon", "affiliate")).toMatchObject({
      state: "account_eligibility_required",
      mode: "official_api"
    });
    expect(getMarketplaceIntegration("mercado-livre", "affiliate")).toMatchObject({
      state: "no_public_affiliate_api",
      mode: "manual"
    });
    expect(getMarketplaceIntegration("shein", "affiliate")).toMatchObject({
      state: "native_affiliate_platform",
      mode: "manual"
    });
    expect(getMarketplaceIntegration("aliexpress", "affiliate")).toMatchObject({
      state: "legacy_api_deprecated",
      mode: "pending_verification"
    });
  });

  it("does not confuse an Affiliate program path with a connected Seller API", () => {
    expect(getMarketplaceIntegration("mercado-livre", "seller")?.state).toBe("not_connected");
    expect(getMarketplaceIntegration("mercado-livre", "affiliate")?.state).toBe("no_public_affiliate_api");
    expect(getMarketplaceIntegration("amazon", "seller")?.state).toBe("not_connected");
    expect(getMarketplaceIntegration("amazon", "affiliate")?.state).toBe("account_eligibility_required");
  });
});
