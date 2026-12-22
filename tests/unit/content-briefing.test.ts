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
  it("includes concrete, exact video production instructions without generating media", () => {
    const text = makeContentBriefing(input)?.text;
    expect(text).toContain("INSTRUÇÃO DE PRODUÇÃO");
    expect(text).toContain("vídeo vertical 9:16 com exatamente 8 segundos");
    expect(text).toContain("Use o benefício informado somente se estiver confirmado.");
    expect(text).toContain("Não invente preços, descontos, avaliações, vendas, resultados ou características.");
    expect(text).not.toContain("Produza uma imagem estática");
    expect(text).not.toContain("Escreva uma legenda curta");
  });
  it("distinguishes static image and caption directions and handles an unknown benefit", () => {
    const image = makeContentBriefing({...input, format: "image", benefit: ""})?.text;
    const caption = makeContentBriefing({...input, format: "caption", benefit: ""})?.text;
    expect(image).toContain("Produza uma imagem estática");
    expect(caption).toContain("Escreva uma legenda curta");
    for (const text of [image, caption]) {
      expect(text).toContain("Não invente benefícios");
      expect(text).toContain("não invente links de afiliado");
      expect(text).not.toContain("exatamente 8 segundos");
    }
  });
  it("rejects blank or excessive inputs and preserves Unicode text", () => {
    expect(makeContentBriefing({...input, productName:"   "})).toBeNull();
    expect(makeContentBriefing({...input, productName:"x".repeat(101)})).toBeNull();
    expect(makeContentBriefing({...input, benefit:"x".repeat(241)})).toBeNull();
    expect(makeContentBriefing({...input, productName:" Café & chá ", benefit:"  Ótimo aroma "})?.text).toContain("Produto: Café & chá");
  });
});
