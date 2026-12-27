import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Exercise the same CSS and card structure as OfficialProducts, offline.
// These are synthetic fixtures used only in the browser test, never in the app.
const css = readFileSync(resolve(process.cwd(), "src/components/official/painel.css"), "utf8");
const image = (width: number, height: number) => "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#d9dce1"/></svg>`
);
const offers = [
  ["Vestido feminino midi com tecido leve e alças ajustáveis", "A partir de R$ 47,52", "Até R$ 7,60", image(240, 500)],
  ["Shorts", "A partir de R$ 24,99", "Até R$ 4,00", image(32, 16)],
  ["Shorts cintura alta com detalhes e título de anúncio longo", "R$ 25,99", "Até R$ 4,16", image(500, 240)],
  ["Vestido estampado", "A partir de R$ 39,99", "Até R$ 6,00", ""],
  ["Teclado mecânico", "A partir de R$ 1.234,56", "Até R$ 123,45", image(100, 100)],
  ["Cabo USB", "R$ 9,99", "Comissão não informada", image(16, 60)],
  ["Produto sem preço", "Preço não informado", "Valor não informado", ""],
  ["Fone de ouvido", "R$ 99,90", "Até R$ 9,99", image(1000, 1000)]
];
const fixture = (stylesheet: string) => `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}${stylesheet}</style></head><body><div class="official-painel"><div class="main"><main class="page"><h1>Produtos — teste visual isolado</h1><div class="pgrid">${offers.map(([title, price, commission, src], index) => `
  <article class="prod" data-sel="${index === 2}">
    <div class="ph">${src ? `<img src="${src}" alt="">` : '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20"/></svg>'}<span class="badge num">Comissão até 16%</span></div>
    <div><div class="from">Shopee</div><h3 title="${title}">${title}</h3></div>
    <div class="meta"><span class="price num">${price}</span><span class="from num">${commission}</span></div>
    <div class="acts"><button class="btn btn-or btn-sm" type="button">Pegar link <svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12h20"/></svg></button><button class="btn btn-ln btn-sm" aria-pressed="${index === 2}" type="button">${index === 2 ? '<svg class="i" aria-hidden="true" viewBox="0 0 24 24"><path d="m3 12 6 6L21 4"/></svg> Selecionado' : "Selecionar"}</button></div>
  </article>`).join("")}</div></main></div></div></body></html>`;

for (const width of [1440, 1024, 390, 320]) {
  test(`official product grid stays aligned with uneven offers at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.setContent(fixture(css));
    const cards = await page.locator(".pgrid .prod").evaluateAll(elements => elements.map(card => {
      const rect = (selector: string) => card.querySelector(selector)!.getBoundingClientRect();
      const outer = card.getBoundingClientRect();
      const photo = rect(".ph"), price = rect(".price"), commission = rect(".meta .from");
      const first = rect(".acts button:first-child"), second = rect(".acts button:last-child");
      return { width: outer.width, height: outer.height, photoWidth: photo.width, photoHeight: photo.height,
        firstTop: first.top - outer.top, secondTop: second.top - outer.top,
        firstHeight: first.height, secondHeight: second.height, commissionBelow: commission.top >= price.bottom,
        overflow: card.scrollWidth > card.clientWidth + 1 };
    }));
    expect(cards).toHaveLength(8);
    for (const card of cards) {
      expect(Math.abs(card.width - cards[0].width)).toBeLessThan(1);
      expect(Math.abs(card.height - cards[0].height)).toBeLessThan(1);
      expect(Math.abs(card.photoWidth - card.photoHeight)).toBeLessThan(1);
      expect(Math.abs(card.firstTop - cards[0].firstTop)).toBeLessThan(1);
      expect(Math.abs(card.secondTop - cards[0].secondTop)).toBeLessThan(1);
      expect(Math.abs(card.firstHeight - cards[0].firstHeight)).toBeLessThan(1);
      expect(Math.abs(card.secondHeight - cards[0].secondHeight)).toBeLessThan(1);
      expect(card.commissionBelow).toBe(true);
      expect(card.overflow).toBe(false);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.locator(".pgrid .prod button").first().focus();
    expect(await page.locator(".pgrid .prod button").first().evaluate(button => getComputedStyle(button).outlineStyle)).toBe("solid");
    await page.screenshot({ path: testInfo.outputPath(`product-grid-${width}.png`), fullPage: true });
  });
}
