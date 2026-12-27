import { describe, expect, it } from "vitest";
import { getOfficialTab, officialPanelPath } from "./official-route";

describe("official dashboard route", () => {
  it("uses the new dashboard for normal and legacy entry", () => {
    expect(officialPanelPath()).toBe("/affiliate/official");
    expect(officialPanelPath("produtos")).toBe("/affiliate/official?tab=produtos");
    expect(getOfficialTab("carteira")).toBe("carteira");
  });
  it.each(["https://example.invalid", "//example.invalid", "produtos&next=evil", ["produtos"], null].map(value => ({ value })))("rejects invalid tab $value", ({ value }) => {
    expect(officialPanelPath(value)).toBe("/affiliate/official");
  });
});
