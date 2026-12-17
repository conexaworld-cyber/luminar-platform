import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  searchShopeeAffiliateProducts: vi.fn(),
  createSupabaseServerClient: vi.fn()
}));

vi.mock("@/lib/shopee-affiliate-api", () => ({
  searchShopeeAffiliateProducts: mocks.searchShopeeAffiliateProducts
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient
}));

import { searchShopeeGarimpo } from "@/app/actions/shopee-garimpo";

describe("Shopee Garimpo release gate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("blocks external and database calls until access controls are ready", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "");

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "A busca oficial será liberada após a conclusão dos controles de plano, créditos e uso do hub Afiliado."
    });
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("rejects malformed input before checking the release gate", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");

    const result = await searchShopeeGarimpo({ keyword: " " });

    expect(result).toEqual({ status: "error", message: "Informe um termo de busca válido." });
    expect(mocks.createSupabaseServerClient).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });
});
