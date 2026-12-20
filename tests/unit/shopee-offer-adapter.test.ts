import { describe, expect, it } from "vitest";
import type { ShopeeAffiliateProduct } from "@/lib/shopee-affiliate-api";
import { normalizeShopeeAffiliateOffer } from "@/lib/affiliate/shopee-offer-adapter";

const product = {
  itemId: "123",
  productName: "Fone Bluetooth",
  productLink: "https://shopee.com.br/product.i.1.123",
  offerLink: "https://shopee.com.br/product.i.1.123",
  imageUrl: "https://cf.shopee.com.br/file/image",
  priceMin: "49.90",
  priceMax: "59.90",
  priceDiscountRate: "20%",
  sales: 321,
  periodStartTime: 1_765_000_000,
  periodEndTime: 1_765_086_400,
  ratingStar: 4.8,
  commissionRate: "5%",
  sellerCommissionRate: "4%",
  shopeeCommissionRate: "1%",
  commission: "2.50",
  shopId: "456",
  shopName: "Loja teste",
  shopType: 1
} satisfies ShopeeAffiliateProduct;

describe("Shopee Affiliate offer adapter", () => {
  it("maps provider values into the shared contract with provenance", () => {
    const offer = normalizeShopeeAffiliateOffer(
      product,
      "2026-12-19T17:00:00.000Z"
    );

    expect(offer.marketplaceId).toBe("shopee");
    expect(offer.hub).toBe("affiliate");
    expect(offer.product).toMatchObject({
      externalId: "123",
      title: "Fone Bluetooth",
      productUrl: product.productLink,
      imageUrl: product.imageUrl
    });
    expect(offer.pricing.min).toMatchObject({
      raw: "49.90",
      value: 49.9,
      sourceField: "productOfferV2.nodes.priceMin",
      observedAt: "2026-12-19T17:00:00.000Z"
    });
    expect(offer.commission.rate.value).toBe(5);
    expect(offer.performance.reportedSales.value).toBe(321);
    expect(offer.offerPeriod.startAt).toBe(
      new Date(1_765_000_000 * 1000).toISOString()
    );
    expect(offer.offerPeriod.endAt).toBe(
      new Date(1_765_086_400 * 1000).toISOString()
    );
  });

  it("uses documented local currency while leaving sales window, rating scale and competition unknown", () => {
    const offer = normalizeShopeeAffiliateOffer(product);

    expect(offer.pricing.currencyCode).toBe("BRL");
    expect(offer.commission.currencyCode).toBe("BRL");
    expect(offer.performance.salesPeriod).toBeNull();
    expect(offer.performance.ratingScaleMax).toBeNull();
    expect(offer.competition).toEqual({
      affiliatePublisherCount: null,
      availability: "not_in_current_offer_query"
    });
  });

  it("converts documented fractional rates to percentage points and preserves raw values", () => {
    const offer = normalizeShopeeAffiliateOffer({...product,commissionRate:"0.123",sellerCommissionRate:"0.1",shopeeCommissionRate:"0.023",priceDiscountRate:"10"});
    expect(offer.commission.rate).toMatchObject({raw:"0.123",value:12.3});
    expect(offer.commission.sellerRate.value).toBe(10);
    expect(offer.commission.marketplaceRate.value).toBe(2.3);
    expect(offer.pricing.discountRate.value).toBe(10);
    expect(normalizeShopeeAffiliateOffer({...product,commissionRate:"5"}).commission.rate.value).toBeNull();
  });

  it("rejects unsafe product and affiliate URLs", () => {
    const offer = normalizeShopeeAffiliateOffer({
      ...product,
      productLink: "http://shopee.com.br/item",
      offerLink: "https://shopee.com.br.attacker.example/item",
      imageUrl: "javascript:alert(1)"
    });

    expect(offer.product.productUrl).toBeNull();
    expect(offer.attribution.affiliateUrl).toBeNull();
    expect(offer.product.imageUrl).toBeNull();
  });

  it("preserves provider raw values when they are not safely numeric", () => {
    const offer = normalizeShopeeAffiliateOffer({
      ...product,
      priceMin: "49,90",
      commissionRate: "5% - 8%"
    });

    expect(offer.pricing.min.raw).toBe("49,90");
    expect(offer.pricing.min.value).toBeNull();
    expect(offer.commission.rate.raw).toBe("5% - 8%");
    expect(offer.commission.rate.value).toBeNull();
  });

  it("keeps unparseable offer period values instead of inventing dates", () => {
    const offer = normalizeShopeeAffiliateOffer({
      ...product,
      periodStartTime: "unknown",
      periodEndTime: null
    });

    expect(offer.offerPeriod.startRaw).toBe("unknown");
    expect(offer.offerPeriod.startAt).toBeNull();
    expect(offer.offerPeriod.endAt).toBeNull();
  });

  it("requires a valid observation timestamp", () => {
    expect(() => normalizeShopeeAffiliateOffer(product, "not-a-date"))
      .toThrow("Invalid offer observation timestamp");
  });
});
