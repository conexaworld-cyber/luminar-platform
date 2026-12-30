import type { ShopeeGarimpoSearchResult } from "@/app/actions/shopee-garimpo";
import { catalogIdentity } from "@/lib/affiliate/shopee-catalog-merge";
import type { NormalizedAffiliateOffer } from "@/lib/affiliate/offer-contract";
import { garimpoLinkRequestSchema,type GarimpoLinkRequest } from "@/lib/affiliate/shopee-garimpo-link-request";

export type CatalogPage = Extract<ShopeeGarimpoSearchResult, { status: "success" }>;
export type CatalogProduct = CatalogPage["products"][number];
export type CatalogSort = "com" | "pre" | "gan";

export function catalogRequest(keyword: string, page = 1, previous?: CatalogPage, smaller = false) {
  const query = keyword.trim();
  return {
    ...(query ? { keyword: query } : { featured: true as const }),
    page,
    ...(previous || smaller ? {
      pageSize: smaller ? 10 as const : previous?.pageSize ?? 50,
      ...(query ? { searchSort: previous?.searchSort ?? 1 } : {})
    } : {})
  };
}

// The official catalog must never display manual/partner rows as Shopee offers.
export function officialCatalogRows(products: CatalogProduct[], sort: CatalogSort) {
  const seen = new Set<string>();
  const rows = products.filter(product => {
    const offer = product.normalizedOffer;
    const id = catalogIdentity(product);
    if (offer.marketplaceId !== "shopee" || offer.source.channel !== "official_api" || !id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  function value(product: CatalogProduct) {
    const offer = product.normalizedOffer;
    return sort === "pre" ? monetary(offer.pricing.min.value, offer.pricing.currencyCode) :
      sort === "gan" ? monetary(offer.commission.perSale.value, offer.commission.currencyCode) :
      commissionRate(offer.commission.rate.value);
  }
  return rows.sort((a, b) => {
    const left = value(a), right = value(b);
    if (left === null) return right === null ? 0 : 1;
    if (right === null) return -1;
    return sort === "pre" ? left - right : right - left;
  });
}

function nonNegative(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value >= 0 ? value : null;
}
function monetary(value: number | null, currency: string | null): number | null {
  return currency === "BRL" ? nonNegative(value) : null;
}
function commissionRate(value: number | null): number | null {
  const rate = nonNegative(value);
  return rate !== null && rate <= 100 ? rate : null;
}
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function offerCardValues(offer: NormalizedAffiliateOffer) {
  const min = monetary(offer.pricing.min.value, offer.pricing.currencyCode);
  const max = monetary(offer.pricing.max.value, offer.pricing.currencyCode);
  const rate = commissionRate(offer.commission.rate.value);
  const commission = monetary(offer.commission.perSale.value, offer.commission.currencyCode);
  return {
    price: min === null ? "Preço não informado" : (max !== null && max > min ? "A partir de " : "") + money(min),
    rate: rate === null ? "Comissão não informada" : "Comissão até " + rate.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%",
    commission: commission === null ? "Valor não informado" : "Até " + money(commission),
    image: trustedShopeeImage(offer.product.imageUrl)
  };
}

export function trustedShopeeImage(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const domain = ["susercontent.com", "shopee.com.br", "shopee.io"].some(host => url.hostname === host || url.hostname.endsWith("." + host));
    return url.protocol === "https:" && domain && !url.username && !url.password && !url.port ? url.href : null;
  } catch { return null; }
}

/** The client selection is local to this displayed page. Only numeric official
 * product identities are sent, never URLs, attribution, title or price. */
export function garimpoSelectionRequest(rows:CatalogProduct[],ids:ReadonlySet<string>,mode:GarimpoLinkRequest["mode"]):GarimpoLinkRequest|null {
  const products=rows.filter(row=>row.normalizedOffer.marketplaceId==="shopee" &&
    row.normalizedOffer.source.channel==="official_api" && ids.has(catalogIdentity(row)??""))
    .map(row=>({shopId:row.normalizedOffer.shop.externalId,itemId:row.normalizedOffer.product.externalId}));
  if (products.length!==ids.size) return null;
  const parsed=garimpoLinkRequestSchema.safeParse({mode,products});
  return parsed.success ? parsed.data:null;
}
