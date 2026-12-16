import { describe, expect, it } from "vitest";
import { getMarketplace, getMarketplacesForHub, MARKETPLACES } from "../../src/lib/marketplaces";

describe("marketplace catalog", () => {
  it("contains the five launch marketplaces", () => {
    expect(MARKETPLACES).toHaveLength(5);
  });

  it("finds a marketplace by stable id", () => {
    expect(getMarketplace("shopee")?.name).toBe("Shopee");
    expect(getMarketplace("unknown")).toBeUndefined();
  });

  it("exposes the catalog to both hubs without assuming API parity", () => {
    expect(getMarketplacesForHub("seller")).toHaveLength(5);
    expect(getMarketplacesForHub("affiliate")).toHaveLength(5);
  });
});