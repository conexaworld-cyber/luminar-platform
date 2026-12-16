import { describe, expect, it } from "vitest";
import {
  getShopeeAffiliateSignalReadiness,
  type NumericEvidence,
  type ShopeeAffiliateOpportunitySignals
} from "../../src/lib/affiliate-opportunity";

const apiEvidence = (value: number): NumericEvidence => ({
  value,
  observedAt: "2026-12-16T12:00:00.000Z",
  origin: { type: "marketplace_api", reference: "approved-endpoint.field" }
});

const unavailableEvidence = (): NumericEvidence => ({
  value: null,
  observedAt: null,
  origin: { type: "unavailable", reason: "Provider field not confirmed" }
});

const completeSignals: ShopeeAffiliateOpportunitySignals = {
  salesLast30Days: apiEvidence(240),
  commissionRatePercent: apiEvidence(8.5),
  commissionPerSale: unavailableEvidence(),
  activeAffiliatePublisherCount: apiEvidence(12)
};

describe("Shopee affiliate opportunity signal readiness", () => {
  it("marks the signal set ready when all three required dimensions have evidence", () => {
    expect(getShopeeAffiliateSignalReadiness(completeSignals)).toEqual({
      status: "ready",
      available: ["recent_sales", "commission", "affiliate_competition"],
      missing: []
    });
  });

  it("accepts commission amount when rate is unavailable", () => {
    const signals = {
      ...completeSignals,
      commissionRatePercent: unavailableEvidence(),
      commissionPerSale: apiEvidence(3.4)
    };

    expect(getShopeeAffiliateSignalReadiness(signals).available).toContain("commission");
  });

  it("does not treat an unavailable value as zero", () => {
    const signals = {
      ...completeSignals,
      salesLast30Days: unavailableEvidence()
    };

    const readiness = getShopeeAffiliateSignalReadiness(signals);
    expect(readiness.status).toBe("partial");
    expect(readiness.missing).toContain("recent_sales");
  });

  it("rejects evidence without an origin reference or derivation", () => {
    const signals = {
      ...completeSignals,
      salesLast30Days: {
        value: 10,
        observedAt: "2026-12-16T12:00:00.000Z",
        origin: { type: "marketplace_api", reference: " " }
      } satisfies NumericEvidence
    };

    expect(getShopeeAffiliateSignalReadiness(signals).missing).toContain("recent_sales");
  });

  it("rejects invalid numbers and missing observation timestamps", () => {
    const signals = {
      ...completeSignals,
      salesLast30Days: {
        value: -1,
        observedAt: "not-a-date",
        origin: { type: "marketplace_api", reference: "approved-endpoint.field" }
      } satisfies NumericEvidence
    };

    expect(getShopeeAffiliateSignalReadiness(signals).missing).toContain("recent_sales");
  });

  it("does not create a readiness result when every dimension is missing", () => {
    const signals: ShopeeAffiliateOpportunitySignals = {
      salesLast30Days: unavailableEvidence(),
      commissionRatePercent: unavailableEvidence(),
      commissionPerSale: unavailableEvidence(),
      activeAffiliatePublisherCount: unavailableEvidence()
    };

    expect(getShopeeAffiliateSignalReadiness(signals).status).toBe("unavailable");
  });
});
