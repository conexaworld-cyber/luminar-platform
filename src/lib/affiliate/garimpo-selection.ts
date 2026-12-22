import type { ShopeeGarimpoSearchResult } from "@/app/actions/shopee-garimpo";

export type GarimpoProduct = Extract<ShopeeGarimpoSearchResult, { status: "success" }>["products"][number];
export const FAVORITE_LIMIT = 20;
export const COMPARE_LIMIT = 3;

export function offerKey(product: GarimpoProduct): string | null {
  const shop = product.normalizedOffer.shop.externalId;
  return product.itemId && shop ? JSON.stringify([shop, product.itemId]) : null;
}

export function hasOffer(items: GarimpoProduct[], product: GarimpoProduct): boolean {
  const key = offerKey(product);
  return key !== null && items.some(item => offerKey(item) === key);
}

// Keep selections in memory only; never persist provider data or account-scoped links.
export function toggleOffer(items: GarimpoProduct[], product: GarimpoProduct, limit: number): GarimpoProduct[] {
  const key = offerKey(product);
  if (!key) return items;
  if (hasOffer(items, product)) return items.filter(item => offerKey(item) !== key);
  return items.length < limit ? [...items, product] : items;
}

export function studioProductName(value: unknown): string {
  return typeof value === "string" ? Array.from(value, char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? " " : char).join("").trim().slice(0, 100).trim() : "";
}

export function studioHref(name: string): string {
  return "/affiliate/studio?" + new URLSearchParams({ produto: studioProductName(name) }).toString();
}
