export type HubId = "seller" | "affiliate";

export type MarketplaceIntegrationState =
  | "not_connected"
  | "in_validation"
  | "account_eligibility_required"
  | "no_public_affiliate_api"
  | "native_affiliate_platform"
  | "legacy_api_deprecated";

export type MarketplaceIntegrationMode =
  | "official_api"
  | "approved_partner_api"
  | "manual"
  | "pending_verification";

export type MarketplaceHubIntegration = {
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

const sellerPending: MarketplaceHubIntegration = {
  state: "not_connected",
  mode: "pending_verification",
  label: "Seller não conectado",
  detail: "A autorização da API Seller precisa ser validada separadamente da integração de afiliados."
};

export const MARKETPLACES = [
  {
    id: "shopee",
    name: "Shopee",
    accent: "#EE4D2D",
    hubs: ["seller", "affiliate"],
    seller: sellerPending,
    affiliate: {
      state: "in_validation",
      mode: "official_api",
      label: "API oficial em validação",
      detail: "A consulta autenticada real e a semântica dos campos ainda precisam ser confirmadas."
    },
    affiliateCreative: "enabled"
  },
  {
    id: "mercado-livre",
    name: "Mercado Livre",
    accent: "#FFE600",
    hubs: ["seller", "affiliate"],
    seller: sellerPending,
    affiliate: {
      state: "no_public_affiliate_api",
      mode: "manual",
      label: "Sem API pública Affiliate",
      detail: "A busca e os links devem usar a central nativa ou parceiro explicitamente aprovado até existir API oficial."
    },
    affiliateCreative: "not_enabled"
  },
  {
    id: "amazon",
    name: "Amazon",
    accent: "#FF9900",
    hubs: ["seller", "affiliate"],
    seller: sellerPending,
    affiliate: {
      state: "account_eligibility_required",
      mode: "official_api",
      label: "Qualificação necessária",
      detail: "A Creators API exige conta Associates aprovada, qualificação do programa e credenciais próprias."
    },
    affiliateCreative: "not_enabled"
  },
  {
    id: "shein",
    name: "SHEIN",
    accent: "#171717",
    hubs: ["seller", "affiliate"],
    seller: sellerPending,
    affiliate: {
      state: "native_affiliate_platform",
      mode: "manual",
      label: "Central nativa de afiliados",
      detail: "O programa brasileiro foi migrado para uma nova plataforma; API pública para automação não foi confirmada."
    },
    affiliateCreative: "not_enabled"
  },
  {
    id: "aliexpress",
    name: "AliExpress",
    accent: "#E43225",
    hubs: ["seller", "affiliate"],
    seller: sellerPending,
    affiliate: {
      state: "legacy_api_deprecated",
      mode: "pending_verification",
      label: "API atual não confirmada",
      detail: "A documentação pública encontrada da Affiliate API antiga está marcada como descontinuada; falta confirmar a substituta."
    },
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

export function getMarketplacesWithAffiliateCreative() {
  return MARKETPLACES.filter((marketplace) => marketplace.affiliateCreative === "enabled");
}
