export const MARKETPLACES = [
  { id: "shopee", name: "Shopee", accent: "#EE4D2D", hubs: ["seller", "affiliate"] },
  { id: "mercado-livre", name: "Mercado Livre", accent: "#FFE600", hubs: ["seller", "affiliate"] },
  { id: "amazon", name: "Amazon", accent: "#FF9900", hubs: ["seller", "affiliate"] },
  { id: "shein", name: "SHEIN", accent: "#171717", hubs: ["seller", "affiliate"] },
  { id: "aliexpress", name: "AliExpress", accent: "#E43225", hubs: ["seller", "affiliate"] }
] as const;

export type MarketplaceId = (typeof MARKETPLACES)[number]["id"];
export type HubId = "seller" | "affiliate";

export function getMarketplace(id: string) {
  return MARKETPLACES.find((marketplace) => marketplace.id === id);
}

export function getMarketplacesForHub(hub: HubId) {
  return MARKETPLACES.filter((marketplace) => marketplace.hubs.includes(hub));
}