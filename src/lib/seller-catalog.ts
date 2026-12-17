export type SellerCatalogStatus = "active" | "inactive";
export type SellerCatalogStatusFilter = "all" | SellerCatalogStatus;

export type SellerCatalogItem = {
  id: string;
  title: string;
  sku: string;
  marketplaceId: string;
  status: SellerCatalogStatus;
};

export type SellerCatalogFilters = {
  query: string;
  marketplaceId: string;
  status: SellerCatalogStatusFilter;
};

export function filterSellerCatalogItems(
  items: readonly SellerCatalogItem[],
  filters: SellerCatalogFilters
): SellerCatalogItem[] {
  const query = filters.query.trim().toLocaleLowerCase("pt-BR");

  return items.filter((item) => {
    const matchesQuery =
      query.length === 0 ||
      item.title.toLocaleLowerCase("pt-BR").includes(query) ||
      item.sku.toLocaleLowerCase("pt-BR").includes(query);
    const matchesMarketplace =
      filters.marketplaceId === "all" || item.marketplaceId === filters.marketplaceId;
    const matchesStatus = filters.status === "all" || item.status === filters.status;

    return matchesQuery && matchesMarketplace && matchesStatus;
  });
}
