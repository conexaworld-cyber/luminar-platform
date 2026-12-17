import { describe, expect, it } from "vitest";
import { getMarketplace, getMarketplacesForHub, getMarketplacesWithAffiliateCreative, MARKETPLACES } from "../../src/lib/marketplaces";

describe("marketplace catalog", () => {
  it("contains the five planned marketplaces", () => { expect(MARKETPLACES).toHaveLength(5); });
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
  it("does not mark any integration as validated prematurely", () => {
    expect(MARKETPLACES.every((item) => item.integrationValidation === "not_validated")).toBe(true);
  });
});
