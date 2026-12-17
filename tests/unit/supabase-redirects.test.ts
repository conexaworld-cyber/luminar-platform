import { afterEach, describe, expect, it } from "vitest";
import { getSafeInternalPath } from "../../src/lib/supabase/config";

describe("Supabase Auth redirect allowlist", () => {
  afterEach(() => {
    // No environment state is changed in these tests.
  });

  it("accepts only known internal destinations", () => {
    expect(getSafeInternalPath("/onboarding")).toBe("/onboarding");
    expect(getSafeInternalPath("/update-password")).toBe("/update-password");
    expect(getSafeInternalPath("/legal/review")).toBe("/legal/review");
    expect(getSafeInternalPath("/affiliate")).toBe("/affiliate");\n    expect(getSafeInternalPath("/privacy")).toBe("/privacy");
  });

  it("rejects external and protocol-relative URLs", () => {
    expect(getSafeInternalPath("https://example.com")).toBe("/onboarding");
    expect(getSafeInternalPath("//example.com")).toBe("/onboarding");
    expect(getSafeInternalPath("/\\\\example.com")).toBe("/onboarding");
  });

  it("rejects unknown internal routes", () => {
    expect(getSafeInternalPath("/admin")).toBe("/onboarding");
    expect(getSafeInternalPath("/api/private")).toBe("/onboarding");
  });
});
