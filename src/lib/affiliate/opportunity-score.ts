export const SHOPEE_OPPORTUNITY_SCORE_VERSION = "v1" as const;

export type ShopeeOpportunityInput = {
  sales?: number | string | null;
  ratingStar?: number | string | null;
  commissionRate?: number | string | null;
  priceDiscountRate?: number | string | null;
};

export type ShopeeOpportunityMetric =
  | "commissionRate"
  | "sales"
  | "ratingStar"
  | "priceDiscountRate";

export type ShopeeOpportunityScore = {
  version: typeof SHOPEE_OPPORTUNITY_SCORE_VERSION;
  score: number | null;
  coverage: number;
  confidence: "high" | "medium" | "low" | "insufficient";
  reasons: Array<{
    metric: ShopeeOpportunityMetric;
    label: string;
    value: number;
    points: number;
    maxPoints: number;
  }>;
};

const METRICS: Array<{
  key: ShopeeOpportunityMetric;
  label: string;
  weight: number;
  ceiling: number;
}> = [
  { key: "commissionRate", label: "Comissão", weight: 30, ceiling: 20 },
  { key: "sales", label: "Vendas reportadas pela Shopee (janela em validação)", weight: 35, ceiling: 1_000 },
  { key: "ratingStar", label: "Avaliação", weight: 25, ceiling: 5 },
  { key: "priceDiscountRate", label: "Desconto", weight: 10, ceiling: 50 }
];

function parseMetric(value: number | string | null | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string") return null;

  const normalized = value.trim().replace(/%$/, "").trim();
  if (!normalized || !/^-?\d+(?:\.\d+)?$/.test(normalized)) return null;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Deterministic, explainable v1 heuristic.
 * Commission is interpreted as percentage points; the measurement window and
 * semantics of the reported sales field are not yet confirmed. No currency
 * conversion or competitor-count inference occurs. Missing metrics are excluded;
 * a score is withheld below 55% signal coverage to avoid false precision.
 */
export function scoreShopeeAffiliateOpportunity(
  product: ShopeeOpportunityInput
): ShopeeOpportunityScore {
  const reasons: ShopeeOpportunityScore["reasons"] = [];
  let availableWeight = 0;
  let earnedPoints = 0;

  for (const metric of METRICS) {
    const value = parseMetric(product[metric.key]);
    if (value === null || value < 0 || value > metric.ceiling) continue;

    const normalized = Math.min(value / metric.ceiling, 1);
    const points = normalized * metric.weight;

    availableWeight += metric.weight;
    earnedPoints += points;
    reasons.push({
      metric: metric.key,
      label: metric.label,
      value,
      points: Math.round(points * 100) / 100,
      maxPoints: metric.weight
    });
  }

  const score =
    availableWeight < 55
      ? null
      : Math.round((earnedPoints / availableWeight) * 100);

  const confidence =
    availableWeight === 0
      ? "insufficient"
      : availableWeight >= 80
        ? "high"
        : availableWeight >= 55
          ? "medium"
          : "low";

  return {
    version: SHOPEE_OPPORTUNITY_SCORE_VERSION,
    score,
    coverage: availableWeight,
    confidence,
    reasons
  };
}
