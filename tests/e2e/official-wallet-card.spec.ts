import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OfficialWalletCard, WalletIcon, walletBalanceLabel, walletDisplayBalance } from "../../src/components/official/official-wallet-card";

const css = readFileSync(resolve(process.cwd(), "src/components/official/painel.css"), "utf8");

function fixture(displayName: string, note = "", open = true) {
  // Render the real component without an authenticated session or a billing backend.
  const card = renderToStaticMarkup(createElement(OfficialWalletCard, {
    initials: "LU", displayName, note, open, onNote: () => undefined,
    siteLink: createElement("a", { href: "/" }, createElement(WalletIcon, { name: "external" }), "Ver site"),
    signOut: createElement("form", null, createElement("button", { type: "button" }, createElement(WalletIcon, { name: "exit" }), "Sair")),
  }));
  return `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}${css}</style></head><body><div class="official-painel"><div class="main"><header class="topbar"><div class="topbar-in"><div class="sp"></div><div class="wl"><button class="wl-pill" type="button"><i class="coin">L</i><span class="wl-num low">${walletDisplayBalance}</span><span class="wl-word">créditos</span></button>${card}</div><button class="btn btn-or btn-sm" id="open-link">Gerar link</button></div></header></div></div></body></html>`;
}

for (const width of [1440, 1024, 390, 320]) {
  test(`official wallet restores the original composition at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 760 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setContent(fixture(width === 320 ? "Nome de conta com sobrenome excepcionalmente longo" : "Luminar"));
    const dialog = page.getByRole("dialog", { name: "Minha conta e créditos" });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(".wl-big")).toHaveText("0");
    await expect(dialog.getByText(walletBalanceLabel)).toBeVisible();
    await expect(dialog.locator(".wl-credit-caption")).toHaveText("Créditos apenas para imagens e vídeos Shopee Afiliado.");
    await expect(dialog.locator(".wl-dots")).toHaveCount(2);
    await expect(dialog.locator(".wl-head svg")).toHaveCount(2);
    await expect(dialog.locator(".wl-menu svg")).toHaveCount(5);
    await expect(dialog.getByText("Plano Core")).toHaveCount(0);
    const buy = dialog.getByRole("button", { name: "Comprar créditos" });
    await expect(buy).toBeVisible();
    expect((await buy.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const bounds = (await dialog.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await dialog.getByRole("button", { name: /Minha conta/ }).focus();
    await page.keyboard.press("Tab");
    await expect(buy).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath(`wallet-${width}.png`) });
  });
}

test("official wallet keeps the unavailable purchase feedback explicit and can be hidden", async ({ page }) => {
  const feedback = "Compra de créditos ainda indisponível. Nenhuma cobrança foi realizada.";
  await page.setContent(fixture("Luminar", feedback));
  await expect(page.getByRole("status")).toHaveText(feedback);
  await expect(page.getByRole("dialog").locator(".wl-big")).toHaveText("0");
  await page.setContent(fixture("Luminar", "", false));
  await expect(page.getByRole("dialog", { name: "Minha conta e créditos" })).toBeHidden();
});
