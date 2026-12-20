import { describe, expect, it } from "vitest";
import {
  scoreShopeeAffiliateOpportunity,
  SHOPEE_OPPORTUNITY_SCORE_VERSION
} from "@/lib/affiliate/opportunity-score";

describe("Shopee opportunity score v1", () => {
  it("scores a complete product deterministically and explains every weighted signal", () => {
    const result = scoreShopeeAffiliateOpportunity({
      commissionRate: "10%",
      sales: 500,
      ratingStar: 4.5,
      priceDiscountRate: "25%"
    });

    expect(result).toEqual({
      version: SHOPEE_OPPORTUNITY_SCORE_VERSION,
      score: 60,
      coverage: 100,
      confidence: "high",
      reasons: [
        { metric: "commissionRate", label: "Comissão", value: 10, points: 15, maxPoints: 30 },
        { metric: "sales", label: "Vendas reportadas pela Shopee (janela em validação)", value: 500, points: 17.5, maxPoints: 35 },
        { metric: "ratingStar", label: "Avaliação", value: 4.5, points: 22.5, maxPoints: 25 },
        { metric: "priceDiscountRate", label: "Desconto", value: 25, points: 5, maxPoints: 10 }
      ]
    });
  });

  it("normalizes only the available metrics and exposes reduced coverage", () => {
    const result = scoreShopeeAffiliateOpportunity({
      sales: 1_000,
      ratingStar: 4
    });

    expect(result.score).toBe(92);
    expect(result.coverage).toBe(60);
    expect(result.confidence).toBe("medium");
    expect(result.reasons).toHaveLength(2);
  });

  it("withholds a numeric score when signal coverage is below 55%", () => {
    const result = scoreShopeeAffiliateOpportunity({
      commissionRate: "20%"
    });

    expect(result.score).toBeNull();
    expect(result.coverage).toBe(30);
    expect(result.confidence).toBe("low");
    expect(result.reasons).toHaveLength(1);
  });

  it("returns insufficient when no metric is usable", () => {
    const result = scoreShopeeAffiliateOpportunity({
      sales: "unknown",
      ratingStar: 8,
      commissionRate: "-1",
      priceDiscountRate: "not available"
    });

    expect(result.score).toBeNull();
    expect(result.coverage).toBe(0);
    expect(result.confidence).toBe("insufficient");
    expect(result.reasons).toEqual([]);
  });

  it("does not silently reinterpret comma decimals or out-of-range provider values", () => {
    const result = scoreShopeeAffiliateOpportunity({
      commissionRate: "5,5%",
      sales: -1,
      ratingStar: 5.1,
      priceDiscountRate: 101
    });

    expect(result.score).toBeNull();
    expect(result.coverage).toBe(0);
  });

  it("allows legitimate zero values without treating them as missing", () => {
    const result = scoreShopeeAffiliateOpportunity({
      sales: 0,
      ratingStar: 0
    });

    expect(result.score).toBe(0);
    expect(result.coverage).toBe(60);
    expect(result.reasons).toHaveLength(2);
  });
});
