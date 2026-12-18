import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  searchShopeeAffiliateProducts: vi.fn(),
  createSupabaseServerClient: vi.fn(),
  isAuthFeatureEnabled: vi.fn(),
  getCurrentLegalDocuments: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  cookieGet: vi.fn()
}));

vi.mock("@/lib/shopee-affiliate-api", () => ({
  searchShopeeAffiliateProducts: mocks.searchShopeeAffiliateProducts
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient
}));

vi.mock("@/lib/supabase/config", () => ({
  isAuthFeatureEnabled: mocks.isAuthFeatureEnabled
}));

vi.mock("@/lib/legal/legal-documents", () => ({
  getCurrentLegalDocuments: mocks.getCurrentLegalDocuments
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: mocks.cookieGet }))
}));

import { searchShopeeGarimpo } from "@/app/actions/shopee-garimpo";

const legalDocuments = [
  { id: "terms-v1", document_type: "terms_of_use" },
  { id: "privacy-v1", document_type: "privacy_notice" }
];

type Membership = {
  workspace_id: string;
  role: string;
  status: string;
};

type WorkspaceOptions = {
  memberships?: Membership[];
  selectedWorkspaceId?: string | null;
};

function prepareAuthorizedWorkspace(role: string, options: WorkspaceOptions = {}) {
  const user = { id: "user-1", email_confirmed_at: "2026-01-01T00:00:00.000Z" };
  const acceptances = [
    { user_id: "user-1", document_version_id: "terms-v1", action_type: "accepted_terms" },
    { user_id: "user-1", document_version_id: "privacy-v1", action_type: "acknowledged_privacy" }
  ];
  const memberships = (options.memberships ?? [
    { workspace_id: "workspace-1", role, status: "active" }
  ]).map((membership) => ({ user_id: "user-1", ...membership }));

  mocks.isAuthFeatureEnabled.mockReturnValue(true);
  mocks.getCurrentLegalDocuments.mockResolvedValue(legalDocuments);
  mocks.getUser.mockResolvedValue({ data: { user }, error: null });
  mocks.cookieGet.mockImplementation((name: string) => {
    if (name !== "luminar_affiliate_workspace") return undefined;
    const selectedWorkspaceId = options.selectedWorkspaceId === undefined
      ? "workspace-1"
      : options.selectedWorkspaceId;
    return selectedWorkspaceId ? { value: selectedWorkspaceId } : undefined;
  });
  mocks.from.mockImplementation((table: string) => {
    const data = (table === "user_legal_acceptances" ? acceptances : memberships) as Array<Record<string, unknown>>;
    const filters: Array<{
      column: string;
      operator: "eq" | "in";
      value: unknown;
    }> = [];
    const query = {
      select: vi.fn(() => query),
      eq: vi.fn((column: string, value: unknown) => {
        filters.push({ column, operator: "eq", value });
        return query;
      }),
      in: vi.fn((column: string, value: unknown[]) => {
        filters.push({ column, operator: "in", value });
        return query;
      }),
      then: (resolve: (value: unknown) => unknown) => {
        const filtered = data.filter((row) => filters.every((filter) => {
          if (filter.operator === "in") {
            return Array.isArray(filter.value) && filter.value.includes(row[filter.column]);
          }
          return row[filter.column] === filter.value;
        }));
        return Promise.resolve({ data: filtered, error: null }).then(resolve);
      }
    };
    return query;
  });
  mocks.createSupabaseServerClient.mockResolvedValue({
    auth: { getUser: mocks.getUser },
    from: mocks.from,
    rpc: mocks.rpc
  });
}

describe("Shopee Garimpo release gate and authorization", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("blocks external and database calls until access controls are ready", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "");

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "A busca oficial será liberada após a validação final dos controles do hub Afiliado."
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

  it("denies analyst before any rate-limit, credit, settlement, or provider call", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("analyst");

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "Você não tem permissão para executar ações que consomem créditos neste workspace."
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it.each([
    ["membership ausente", []],
    ["membership suspensa", [{ workspace_id: "workspace-1", role: "member", status: "suspended" }]]
  ])("fails closed when %s", async (_description, memberships) => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("member", { memberships });

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "Você não tem permissão para executar ações que consomem créditos neste workspace."
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it("fails closed when the selected workspace does not match an active membership", async () => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace("member", { selectedWorkspaceId: "workspace-2" });

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "Você não tem permissão para executar ações que consomem créditos neste workspace."
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });

  it.each(["owner", "admin", "member"])("keeps %s authorized for the existing rate-limit flow", async (role) => {
    vi.stubEnv("LUMINAR_AFFILIATE_SEARCH_RELEASED", "true");
    prepareAuthorizedWorkspace(role);
    mocks.rpc.mockResolvedValue({ data: false, error: null });

    const result = await searchShopeeGarimpo({ keyword: "fone bluetooth" });

    expect(result).toEqual({
      status: "error",
      message: "Limite de buscas atingido. Aguarde antes de tentar novamente."
    });
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("consume_hub_action_rate_limit", expect.objectContaining({
      p_workspace_id: "workspace-1",
      p_hub_key: "affiliate",
      p_action_key: "affiliate.shopee.garimpo.search"
    }));
    expect(mocks.searchShopeeAffiliateProducts).not.toHaveBeenCalled();
  });
});
