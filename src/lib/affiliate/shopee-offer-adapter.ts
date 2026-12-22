import type { ShopeeAffiliateProduct } from "@/lib/shopee-affiliate-api";
import type {
  AffiliateProviderNumericValue,
  NormalizedAffiliateOffer
} from "@/lib/affiliate/offer-contract";

function rawValue(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return String(value).trim() || null;
}

function numericValue(value: string | number | null | undefined): number | null {
  const raw = rawValue(value);
  if (raw === null) return null;

  const normalized = raw.replace(/%$/, "").trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return null;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function providerNumeric(
  value: string | number | null | undefined,
  sourceField: string,
  observedAt: string
): AffiliateProviderNumericValue {
  return {
    raw: rawValue(value),
    value: numericValue(value),
    sourceField,
    observedAt
  };
}

// Official rate strings use fractions (0.123 = 12.3%). Explicit percent
// strings are tolerated from older responses, but ambiguous rates fail closed.
function commissionPercent(value: string | number | null | undefined, sourceField: string, observedAt: string): AffiliateProviderNumericValue {
  const raw = rawValue(value);
  const parsed = numericValue(value);
  const percent = raw?.endsWith("%") === true;
  const valid = parsed !== null && parsed >= 0 && parsed <= (percent ? 100 : 1);
  return {raw, value: valid ? Number((percent ? parsed : parsed * 100).toPrecision(15)) : null, sourceField, observedAt};
}

function safeShopeeUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      (url.hostname !== "shopee.com.br" &&
        !url.hostname.endsWith(".shopee.com.br"))
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function safeHttpsUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function timestampToIso(value: string | number | null | undefined): string | null {
  const raw = rawValue(value);
  if (raw === null) return null;

  let timestamp: number;
  if (/^\d+(?:\.\d+)?$/.test(raw)) {
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) return null;
    timestamp = numeric < 1_000_000_000_000 ? numeric * 1000 : numeric;
  } else {
    timestamp = Date.parse(raw);
  }

  if (!Number.isFinite(timestamp)) return null;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Converts the Affiliate Open API offer into Luminar's cross-marketplace
 * contract according to the Brazil provider documentation. Never infer sales
 * windows or competitive publisher counts from offer validity dates. Provider values and field paths are retained for traceability.
 */
export function normalizeShopeeAffiliateOffer(
  product: ShopeeAffiliateProduct,
  fetchedAt = new Date().toISOString()
): NormalizedAffiliateOffer {
  const fetchedAtDate = new Date(fetchedAt);
  if (Number.isNaN(fetchedAtDate.getTime())) {
    throw new Error("Invalid offer observation timestamp.");
  }
  const observedAt = fetchedAtDate.toISOString();

  return {
    marketplaceId: "shopee",
    hub: "affiliate",
    fetchedAt: observedAt,
    source: {
      channel: "official_api",
      api: "affiliate",
      operation: "productOfferV2"
    },
    product: {
      externalId: rawValue(product.itemId),
      title: rawValue(product.productName),
      productUrl: safeShopeeUrl(product.productLink),
      imageUrl: safeHttpsUrl(product.imageUrl)
    },
    shop: {
      externalId: rawValue(product.shopId),
      name: rawValue(product.shopName),
      type: Array.isArray(product.shopType)
        ? (product.shopType.length === 1 ? product.shopType[0] : null)
        : product.shopType
    },
    pricing: {
      min: providerNumeric(product.priceMin, "productOfferV2.nodes.priceMin", observedAt),
      max: providerNumeric(product.priceMax, "productOfferV2.nodes.priceMax", observedAt),
      discountRate: providerNumeric(
        product.priceDiscountRate,
        "productOfferV2.nodes.priceDiscountRate",
        observedAt
      ),
      currencyCode: "BRL"
    },
    commission: {
      rate: commissionPercent(
        product.commissionRate,
        "productOfferV2.nodes.commissionRate",
        observedAt
      ),
      sellerRate: commissionPercent(
        product.sellerCommissionRate,
        "productOfferV2.nodes.sellerCommissionRate",
        observedAt
      ),
      marketplaceRate: commissionPercent(
        product.shopeeCommissionRate,
        "productOfferV2.nodes.shopeeCommissionRate",
        observedAt
      ),
      perSale: providerNumeric(
        product.commission,
        "productOfferV2.nodes.commission",
        observedAt
      ),
      currencyCode: "BRL"
    },
    offerPeriod: {
      startAt: timestampToIso(product.periodStartTime),
      endAt: timestampToIso(product.periodEndTime),
      startRaw: rawValue(product.periodStartTime),
      endRaw: rawValue(product.periodEndTime),
      startSourceField: "productOfferV2.nodes.periodStartTime",
      endSourceField: "productOfferV2.nodes.periodEndTime"
    },
    performance: {
      reportedSales: providerNumeric(
        product.sales,
        "productOfferV2.nodes.sales",
        observedAt
      ),
      salesPeriod: null,
      rating: providerNumeric(
        product.ratingStar,
        "productOfferV2.nodes.ratingStar",
        observedAt
      ),
      ratingScaleMax: null
    },
    attribution: {
      affiliateUrl: safeShopeeUrl(product.offerLink)
    },
    competition: {
      affiliatePublisherCount: null,
      availability: "not_in_current_offer_query"
    }
  };
}
