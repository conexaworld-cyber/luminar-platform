import { describe, expect, it } from "vitest";
import {
  getShopeeAffiliateSignalReadiness,
  type MonetaryEvidence,
  type NumericEvidence,
  type PeriodNumericEvidence,
  type ShopeeAffiliateOpportunitySignals
} from "../../src/lib/affiliate-opportunity";

const apiEvidence = (value: number): NumericEvidence => ({
  value,
  observedAt: "2026-12-16T12:00:00.000Z",
  origin: { type: "marketplace_api", reference: "approved-endpoint.field" }
});

const apiMoneyEvidence = (value: number, currency = "BRL"): MonetaryEvidence => ({
  ...apiEvidence(value),
  currency
});

const unavailableEvidence = (): NumericEvidence => ({
  value: null,
  observedAt: null,
  origin: { type: "unavailable", reason: "Provider field not confirmed" }
});

const unavailableMoneyEvidence = (): MonetaryEvidence => ({
  ...unavailableEvidence(),
  currency: null
});

const monthlySalesEvidence = (value: number): PeriodNumericEvidence => ({
  ...apiEvidence(value),
  periodStart: "2026-11-16T00:00:00.000Z",
  periodEnd: "2026-12-16T00:00:00.000Z"
});

const completeSignals: ShopeeAffiliateOpportunitySignals = {
  monthlySales: monthlySalesEvidence(240),
  commissionRatePercent: apiEvidence(8.5),
  commissionPerSale: unavailableMoneyEvidence(),
  affiliatePublisherCount: apiEvidence(12)
};

describe("Shopee affiliate opportunity signal readiness", () => {
  it("marks the signal set ready when all three required dimensions have evidence", () => {
    expect(getShopeeAffiliateSignalReadiness(completeSignals)).toEqual({
      status: "ready",
      available: ["recent_sales", "commission", "affiliate_competition"],
      missing: []
    });
  });

  it("accepts commission amount when rate is unavailable and currency is explicit", () => {
    const signals = {
      ...completeSignals,
      commissionRatePercent: unavailableEvidence(),
      commissionPerSale: apiMoneyEvidence(3.4, "BRL")
    };

    expect(getShopeeAffiliateSignalReadiness(signals).available).toContain("commission");
  });

  it("rejects a fixed commission amount without a currency", () => {
    const signals = {
      ...completeSignals,
      commissionRatePercent: unavailableEvidence(),
      commissionPerSale: apiMoneyEvidence(3.4, "")
    };

    expect(getShopeeAffiliateSignalReadiness(signals).missing).toContain("commission");
  });

  it("does not treat an unavailable value as zero", () => {
    const signals = {
      ...completeSignals,
      monthlySales: {
        ...monthlySalesEvidence(0),
        value: null,
        origin: { type: "unavailable", reason: "Provider field not confirmed" }
      } satisfies PeriodNumericEvidence
    };

    const readiness = getShopeeAffiliateSignalReadiness(signals);
    expect(readiness.status).toBe("partial");
    expect(readiness.missing).toContain("recent_sales");
  });

  it("rejects evidence without an origin reference or derivation", () => {
    const signals = {
      ...completeSignals,
      monthlySales: {
        ...monthlySalesEvidence(10),
        origin: { type: "marketplace_api", reference: " " }
      } satisfies PeriodNumericEvidence
    };

    expect(getShopeeAffiliateSignalReadiness(signals).missing).toContain("recent_sales");
  });

  it("rejects monthly sales without a valid explicit period", () => {
    const signals = {
      ...completeSignals,
      monthlySales: {
        ...monthlySalesEvidence(10),
        periodEnd: "2026-11-01T00:00:00.000Z"
      } satisfies PeriodNumericEvidence
    };

    expect(getShopeeAffiliateSignalReadiness(signals).missing).toContain("recent_sales");
  });

  it("rejects invalid numbers and missing observation timestamps", () => {
    const signals = {
      ...completeSignals,
      monthlySales: {
        ...monthlySalesEvidence(-1),
        observedAt: "not-a-date"
      } satisfies PeriodNumericEvidence
    };

    expect(getShopeeAffiliateSignalReadiness(signals).missing).toContain("recent_sales");
  });

  it("does not create a readiness result when every dimension is missing", () => {
    const signals: ShopeeAffiliateOpportunitySignals = {
      monthlySales: {
        ...unavailableEvidence(),
        periodStart: null,
        periodEnd: null
      },
      commissionRatePercent: unavailableEvidence(),
      commissionPerSale: unavailableMoneyEvidence(),
      affiliatePublisherCount: unavailableEvidence()
    };

    expect(getShopeeAffiliateSignalReadiness(signals).status).toBe("unavailable");
  });
});
