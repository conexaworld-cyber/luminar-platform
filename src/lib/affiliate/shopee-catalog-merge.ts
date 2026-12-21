import { shopeeProductIdentitySchema } from "@/lib/affiliate/shopee-link-contract";
type CatalogEntry = { normalizedOffer: {
  shop: {externalId: string | null}; product: {externalId: string | null}; source: {channel: string};
} };

// Stable marketplace identity, independent of title, price or provider.
export function catalogIdentity(item: CatalogEntry): string | null {
  const id = shopeeProductIdentitySchema.safeParse({
    shopId:item.normalizedOffer.shop.externalId,itemId:item.normalizedOffer.product.externalId
  });
  return id.success ? id.data.shopId + ":" + id.data.itemId : null;
}
export function mergeShopeeCatalog<T extends CatalogEntry>(official: readonly T[], partner: readonly T[], limit: number): T[] {
  const seen = new Set<string>();
  const merged: T[] = [];
  for (const [items, channel] of [[official,"official_api"],[partner,"approved_partner_api"]] as const) {
    for (const item of items) {
      if (merged.length >= limit) return merged;
      if (item.normalizedOffer.source.channel !== channel) continue;
      const identity = catalogIdentity(item);
      if (!identity || seen.has(identity)) continue;
      seen.add(identity);
      merged.push(item);
    }
  }
  return merged;
}
// Earlier pages take precedence; revisiting invalidates later snapshots.
export function uniqueCatalogPage<T extends CatalogEntry>(pages: Map<number,Set<string>>, page: number, items: readonly T[]): T[] {
  const seen = new Set<string>();
  for (const [index, keys] of pages) {
    if (index < page) for (const key of keys) seen.add(key);
    else pages.delete(index);
  }
  const current = new Set<string>();
  const result = items.filter(item => {
    const key = catalogIdentity(item);
    if (!key || seen.has(key) || current.has(key)) return false;
    current.add(key);
    return true;
  });
  pages.set(page,current);
  return result;
}
