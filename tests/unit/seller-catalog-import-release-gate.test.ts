import { afterEach, describe, expect, it, vi } from "vitest";
import { isSellerCatalogCsvImportEnabled } from "@/lib/supabase/config";

describe("Seller CSV import release gate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is disabled when no release flag is configured", () => {
    expect(isSellerCatalogCsvImportEnabled()).toBe(false);
  });

  it("stays disabled when the import flag is true but Auth and legal release are closed", () => {
    vi.stubEnv("LUMINAR_SELLER_CSV_IMPORT_RELEASED", "true");
    vi.stubEnv("LUMINAR_AUTH_ENABLED", "false");
    vi.stubEnv("LUMINAR_LEGAL_CONSENT_READY", "false");

    expect(isSellerCatalogCsvImportEnabled()).toBe(false);
  });

  it("does not open when the feature flag is true but server-only prerequisites are missing", () => {
    vi.stubEnv("LUMINAR_SELLER_CSV_IMPORT_RELEASED", "true");
    vi.stubEnv("LUMINAR_AUTH_ENABLED", "true");
    vi.stubEnv("LUMINAR_LEGAL_CONSENT_READY", "true");
    vi.stubEnv("LEGAL_CONSENT_SIGNING_SECRET", "");
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://luminar-test.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "test-publishable-key");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://luminar.example.test");

    expect(isSellerCatalogCsvImportEnabled()).toBe(false);
  });
});
