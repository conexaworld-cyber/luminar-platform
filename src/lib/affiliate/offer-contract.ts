import type { MarketplaceId } from "@/lib/marketplaces";

export type AffiliateProviderNumericValue = {
  raw: string | null;
  value: number | null;
  sourceField: string;
  observedAt: string;
};

export type AffiliateProviderPeriod = {
  startAt: string | null;
  endAt: string | null;
  startRaw: string | null;
  endRaw: string | null;
  startSourceField: string;
  endSourceField: string;
};

export type NormalizedAffiliateOffer = {
  marketplaceId: MarketplaceId;
  hub: "affiliate";
  fetchedAt: string;
  source: {
    channel: "official_api" | "approved_partner_api" | "manual";
    api: "affiliate";
    operation: string;
  };
  product: {
    externalId: string | null;
    title: string | null;
    productUrl: string | null;
    imageUrl: string | null;
  };
  shop: {
    externalId: string | null;
    name: string | null;
    type: number | null;
  };
  pricing: {
    min: AffiliateProviderNumericValue;
    max: AffiliateProviderNumericValue;
    discountRate: AffiliateProviderNumericValue;
    currencyCode: "BRL" | null;
  };
  commission: {
    rate: AffiliateProviderNumericValue;
    sellerRate: AffiliateProviderNumericValue;
    marketplaceRate: AffiliateProviderNumericValue;
    perSale: AffiliateProviderNumericValue;
    currencyCode: "BRL" | null;
  };
  offerPeriod: AffiliateProviderPeriod;
  performance: {
    reportedSales: AffiliateProviderNumericValue;
    salesPeriod: AffiliateProviderPeriod | null;
    rating: AffiliateProviderNumericValue;
    ratingScaleMax: null;
  };
  attribution: {
    affiliateUrl: string | null;
  };
  competition: {
    affiliatePublisherCount: null;
    availability: "not_in_current_offer_query";
  };
};
