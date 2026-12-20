import { describe, expect, it } from "vitest";
import { COMPARE_LIMIT, FAVORITE_LIMIT, hasOffer, offerKey, studioHref, studioProductName, toggleOffer, type GarimpoProduct } from "@/lib/affiliate/garimpo-selection";

function offer(itemId: string, shop: string | null = "shop"): GarimpoProduct {
  return { itemId, normalizedOffer: { shop: { externalId: shop } } } as GarimpoProduct;
}

describe("Garimpo selection", () => {
  it("uses both shop and item identity and removes duplicates by identity", () => {
    const a = offer("1"), b = offer("1", "other");
    expect(offerKey(a)).not.toBe(offerKey(b));
    const items = toggleOffer(toggleOffer([], a, COMPARE_LIMIT), b, COMPARE_LIMIT);
    expect(hasOffer(items, offer("1"))).toBe(true);
    expect(toggleOffer(items, offer("1"), COMPARE_LIMIT)).toEqual([b]);
  });
  it("rejects missing identity and respects both limits", () => {
    for (const limit of [COMPARE_LIMIT, FAVORITE_LIMIT]) {
      const items = Array.from({ length: limit }, (_, i) => offer(String(i)));
      expect(toggleOffer(items, offer("new"), limit)).toBe(items);
      expect(toggleOffer([], offer("1", null), limit)).toEqual([]);
      expect(toggleOffer([], offer(""), limit)).toEqual([]);
      expect(toggleOffer(items, items[0], limit)).toHaveLength(limit - 1);
    }
  });
  it("passes only bounded editable product text, not links or other data", () => {
    expect(studioProductName(["one", "two"])).toBe("");
    expect(studioProductName(" X\nY ")).toBe("X Y");
    expect(studioProductName("a".repeat(120))).toHaveLength(100);
    const name = "Fone & cabo #1";
    const url = new URL(studioHref(name), "https://example.test");
    expect(url.pathname).toBe("/affiliate/studio");
    expect([...url.searchParams]).toEqual([["produto", name]]);
  });
});
