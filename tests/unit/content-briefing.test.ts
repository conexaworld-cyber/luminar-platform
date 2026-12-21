import { describe, expect, it } from "vitest";
import { makeContentBriefing } from "@/lib/affiliate/content-briefing";

const input = { productName: "Fone Bluetooth", benefit: "Conexão sem fio", channel: "TikTok", format: "video" } as const;
describe("local editorial briefing", () => {
  it("creates a text-only plan using exactly the user's product and benefit", () => {
    const result = makeContentBriefing(input);
    expect(result?.text).toContain("Produto: Fone Bluetooth");
    expect(result?.text).toContain("Benefício: Conexão sem fio");
    expect(result?.text).toContain("0–2s · Gancho");
    expect(result?.text).toContain("Planejamento manual");
    expect(result?.text).not.toContain("https://");
  });
  it.each(["image", "caption"] as const)("supports %s without media generation", format => {
    const result = makeContentBriefing({...input, format, benefit: ""});
    expect(result?.text).toContain("Benefício: A definir antes da produção.");
    expect(result?.text).toContain("Chamada para ação");
    expect(result?.text).not.toContain("0–2s");
  });
  it("rejects blank or excessive inputs and preserves Unicode text", () => {
    expect(makeContentBriefing({...input, productName:"   "})).toBeNull();
    expect(makeContentBriefing({...input, productName:"x".repeat(101)})).toBeNull();
    expect(makeContentBriefing({...input, benefit:"x".repeat(241)})).toBeNull();
    expect(makeContentBriefing({...input, productName:" Café & chá ", benefit:"  Ótimo aroma "})?.text).toContain("Produto: Café & chá");
  });
});
