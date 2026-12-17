export type EvidenceOrigin =
  | { type: "marketplace_api"; reference: string }
  | { type: "luminar_derived"; derivation: string }
  | { type: "unavailable"; reason: string };

export type NumericEvidence = {
  value: number | null;
  observedAt: string | null;
  origin: EvidenceOrigin;
};

export type PeriodNumericEvidence = NumericEvidence & {
  periodStart: string | null;
  periodEnd: string | null;
};

export type MonetaryEvidence = NumericEvidence & {
  currency: string | null;
};

export type ShopeeAffiliateOpportunitySignals = {
  monthlySales: PeriodNumericEvidence;
  commissionRatePercent: NumericEvidence;
  commissionPerSale: MonetaryEvidence;
  affiliatePublisherCount: NumericEvidence;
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

function isValidMonthlySalesEvidence(evidence: PeriodNumericEvidence): boolean {
  if (!isNonNegativeIntegerEvidence(evidence)) return false;
  if (
    evidence.periodStart === null ||
    evidence.periodEnd === null ||
    Number.isNaN(Date.parse(evidence.periodStart)) ||
    Number.isNaN(Date.parse(evidence.periodEnd))
  ) {
    return false;
  }

  return Date.parse(evidence.periodStart) < Date.parse(evidence.periodEnd);
}

function isCommissionRateEvidence(evidence: NumericEvidence): boolean {
  return (
    hasValidObservation(evidence) &&
    evidence.value !== null &&
    evidence.value >= 0 &&
    evidence.value <= 100
  );
}

function isNonNegativeMonetaryEvidence(evidence: MonetaryEvidence): boolean {
  return (
    hasValidObservation(evidence) &&
    evidence.value !== null &&
    evidence.value >= 0 &&
    evidence.currency !== null &&
    /^[A-Z]{3}$/.test(evidence.currency)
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

  if (isValidMonthlySalesEvidence(signals.monthlySales)) {
    available.push("recent_sales");
  }

  const hasCommission =
    isCommissionRateEvidence(signals.commissionRatePercent) ||
    isNonNegativeMonetaryEvidence(signals.commissionPerSale);

  if (hasCommission) {
    available.push("commission");
  }

  if (isNonNegativeIntegerEvidence(signals.affiliatePublisherCount)) {
    available.push("affiliate_competition");
  }

  const allSignalGroups: OpportunitySignalGroup[] = [
    "recent_sales",
    "commission",
    "affiliate_competition"
  ];
  const missing = allSignalGroups.filter((signal) => !available.includes(signal));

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
