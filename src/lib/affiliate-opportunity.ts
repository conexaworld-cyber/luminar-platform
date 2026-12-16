export type EvidenceOrigin =
  | { type: "marketplace_api"; reference: string }
  | { type: "luminar_derived"; derivation: string }
  | { type: "unavailable"; reason: string };

export type NumericEvidence = {
  value: number | null;
  observedAt: string | null;
  origin: EvidenceOrigin;
};

export type ShopeeAffiliateOpportunitySignals = {
  salesLast30Days: NumericEvidence;
  commissionRatePercent: NumericEvidence;
  commissionPerSale: NumericEvidence;
  activeAffiliatePublisherCount: NumericEvidence;
};

export type OpportunitySignalGroup =
  | "recent_sales"
  | "commission"
  | "affiliate_competition";

export type OpportunitySignalReadiness = {
  status: "ready" | "partial" | "unavailable";
  available: OpportunitySignalGroup[];
  missing: OpportunitySignalGroup[];
};

function hasValidObservation(evidence: NumericEvidence): boolean {
  if (
    evidence.value === null ||
    !Number.isFinite(evidence.value) ||
    evidence.observedAt === null ||
    Number.isNaN(Date.parse(evidence.observedAt))
  ) {
    return false;
  }

  if (evidence.origin.type === "marketplace_api") {
    return evidence.origin.reference.trim().length > 0;
  }

  if (evidence.origin.type === "luminar_derived") {
    return evidence.origin.derivation.trim().length > 0;
  }

  return false;
}

function isNonNegativeIntegerEvidence(evidence: NumericEvidence): boolean {
  return (
    hasValidObservation(evidence) &&
    evidence.value !== null &&
    Number.isInteger(evidence.value) &&
    evidence.value >= 0
  );
}

function isCommissionRateEvidence(evidence: NumericEvidence): boolean {
  return (
    hasValidObservation(evidence) &&
    evidence.value !== null &&
    evidence.value >= 0 &&
    evidence.value <= 100
  );
}

function isNonNegativeAmountEvidence(evidence: NumericEvidence): boolean {
  return (
    hasValidObservation(evidence) &&
    evidence.value !== null &&
    evidence.value >= 0
  );
}

/**
 * Checks whether the minimum evidence required by Garimpo is present.
 * This is a completeness check only: it does not estimate potential or rank products.
 */
export function getShopeeAffiliateSignalReadiness(
  signals: ShopeeAffiliateOpportunitySignals
): OpportunitySignalReadiness {
  const available: OpportunitySignalGroup[] = [];

  if (isNonNegativeIntegerEvidence(signals.salesLast30Days)) {
    available.push("recent_sales");
  }

  const hasCommission =
    isCommissionRateEvidence(signals.commissionRatePercent) ||
    isNonNegativeAmountEvidence(signals.commissionPerSale);

  if (hasCommission) {
    available.push("commission");
  }

  if (isNonNegativeIntegerEvidence(signals.activeAffiliatePublisherCount)) {
    available.push("affiliate_competition");
  }

  const missing: OpportunitySignalGroup[] = [
    "recent_sales",
    "commission",
    "affiliate_competition"
  ].filter((signal) => !available.includes(signal as OpportunitySignalGroup));

  return {
    status:
      missing.length === 0
        ? "ready"
        : available.length === 0
          ? "unavailable"
          : "partial",
    available,
    missing
  };
}
