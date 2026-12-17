export type HubId = "seller" | "affiliate";
export type IntegrationValidation = "not_validated";
export type AffiliateCreativeAvailability = "enabled" | "not_enabled";

type MarketplaceDefinition = {
  id: string;
  name: string;
  accent: string;
  hubs: readonly HubId[];
  integrationValidation: IntegrationValidation;
  affiliateCreative: AffiliateCreativeAvailability;
};

export const MARKETPLACES = [
  { id: "shopee", name: "Shopee", accent: "#EE4D2D", hubs: ["seller", "affiliate"], integrationValidation: "not_validated", affiliateCreative: "enabled" },
  { id: "mercado-livre", name: "Mercado Livre", accent: "#FFE600", hubs: ["seller", "affiliate"], integrationValidation: "not_validated", affiliateCreative: "not_enabled" },
  { id: "amazon", name: "Amazon", accent: "#FF9900", hubs: ["seller", "affiliate"], integrationValidation: "not_validated", affiliateCreative: "not_enabled" },
  { id: "shein", name: "SHEIN", accent: "#171717", hubs: ["seller", "affiliate"], integrationValidation: "not_validated", affiliateCreative: "not_enabled" },
  { id: "aliexpress", name: "AliExpress", accent: "#E43225", hubs: ["seller", "affiliate"], integrationValidation: "not_validated", affiliateCreative: "not_enabled" }
] as const satisfies readonly MarketplaceDefinition[];

export type MarketplaceId = (typeof MARKETPLACES)[number]["id"];

export function getMarketplace(id: string) {
  return MARKETPLACES.find((marketplace) => marketplace.id === id);
}

export function getMarketplacesForHub(hub: HubId) {
  return MARKETPLACES.filter((marketplace) => marketplace.hubs.includes(hub));
}

export function getMarketplacesWithAffiliateCreative() {
  return MARKETPLACES.filter((marketplace) => marketplace.affiliateCreative === "enabled");
}
