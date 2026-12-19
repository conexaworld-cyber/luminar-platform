export type HubId = "seller" | "affiliate";
export type MarketplaceLaunchAccess = "launch" | "coming_soon";

export type MarketplaceIntegrationState =
  | "not_connected"
  | "in_validation"
  | "account_eligibility_required"
  | "no_public_affiliate_api"
  | "native_affiliate_platform"
  | "legacy_api_deprecated"
  | "coming_soon";

export type MarketplaceIntegrationMode =
  | "official_api"
  | "approved_partner_api"
  | "manual"
  | "pending_verification";

export type MarketplaceHubIntegration = {
  launchAccess: MarketplaceLaunchAccess;
  state: MarketplaceIntegrationState;
  mode: MarketplaceIntegrationMode;
  label: string;
  detail: string;
};

type MarketplaceDefinition = {
  id: string;
  name: string;
  accent: string;
  hubs: readonly HubId[];
  seller: MarketplaceHubIntegration;
  affiliate: MarketplaceHubIntegration;
  affiliateCreative: "enabled" | "not_enabled";
};

const shopeeSeller: MarketplaceHubIntegration = {
  launchAccess: "launch",
  state: "not_connected",
  mode: "official_api",
  label: "API Seller pendente",
  detail: "O catálogo central faz parte do lançamento Shopee. Publicação, estoque e pedidos só serão habilitados depois da autorização e validação da API Seller oficial."
};

const shopeeAffiliate: MarketplaceHubIntegration = {
  launchAccess: "launch",
  state: "in_validation",
  mode: "official_api",
  label: "API oficial em validação",
  detail: "A consulta autenticada real e a semântica dos campos da Shopee Affiliate API ainda precisam ser confirmadas antes da liberação da busca."
};

function comingSoon(): MarketplaceHubIntegration {
  return {
    launchAccess: "coming_soon",
    state: "coming_soon",
    mode: "pending_verification",
    label: "Em breve",
    detail: "Este marketplace está fora do primeiro lançamento. O acesso permanece bloqueado enquanto a Luminar concentra o desenvolvimento na Shopee."
  };
}

export const MARKETPLACES = [
  {
    id: "shopee",
    name: "Shopee",
    accent: "#EE4D2D",
    hubs: ["seller", "affiliate"],
    seller: shopeeSeller,
    affiliate: shopeeAffiliate,
    affiliateCreative: "enabled"
  },
  {
    id: "mercado-livre",
    name: "Mercado Livre",
    accent: "#FFE600",
    hubs: ["seller", "affiliate"],
    seller: comingSoon(),
    affiliate: comingSoon(),
    affiliateCreative: "not_enabled"
  },
  {
    id: "amazon",
    name: "Amazon",
    accent: "#FF9900",
    hubs: ["seller", "affiliate"],
    seller: comingSoon(),
    affiliate: comingSoon(),
    affiliateCreative: "not_enabled"
  },
  {
    id: "shein",
    name: "SHEIN",
    accent: "#171717",
    hubs: ["seller", "affiliate"],
    seller: comingSoon(),
    affiliate: comingSoon(),
    affiliateCreative: "not_enabled"
  },
  {
    id: "aliexpress",
    name: "AliExpress",
    accent: "#E43225",
    hubs: ["seller", "affiliate"],
    seller: comingSoon(),
    affiliate: comingSoon(),
    affiliateCreative: "not_enabled"
  }
] as const satisfies readonly MarketplaceDefinition[];

export type MarketplaceId = (typeof MARKETPLACES)[number]["id"];

export function getMarketplace(id: string) {
  return MARKETPLACES.find((marketplace) => marketplace.id === id);
}

export function getMarketplacesForHub(hub: HubId) {
  return MARKETPLACES.filter((marketplace) => marketplace.hubs.includes(hub));
}

export function getMarketplaceIntegration(id: string, hub: HubId) {
  const marketplace = getMarketplace(id);
  return marketplace?.[hub];
}

export function isMarketplaceAvailableForHub(id: string, hub: HubId): boolean {
  return getMarketplaceIntegration(id, hub)?.launchAccess === "launch";
}

export function getMarketplacesWithAffiliateCreative() {
  return MARKETPLACES.filter((marketplace) => marketplace.affiliateCreative === "enabled");
}
