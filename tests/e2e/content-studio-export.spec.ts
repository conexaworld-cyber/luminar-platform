import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("Studio exports a local text briefing, invalidates old output, and fits mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/affiliate/studio?produto=Fone%20Bluetooth");
  await expect(page.getByRole("link", {name:"Baixar texto"})).toHaveCount(0);
  await page.getByLabel("Benefício que merece destaque").fill("Conexão sem fio");
  await page.getByRole("button", {name:"Imagem", exact:false}).click();
  await page.getByLabel("Canal de divulgação").selectOption("Instagram Feed");
  await page.getByRole("button", {name:"Organizar briefing"}).click();
  const content = page.getByLabel("Briefing completo");
  await expect(content).toHaveValue(/Produto: Fone Bluetooth/);
  await expect(content).toHaveValue(/Benefício: Conexão sem fio/);
  await expect(content).toHaveValue(/Canal: Instagram Feed/);
  await expect(content).toHaveValue(/Formato: Imagem estática/);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", {name:"Baixar texto"}).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("luminar-briefing.txt");
  const path = await download.path();
  expect(await readFile(path, "utf8")).toBe(await content.inputValue());
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.getByLabel("Produto ou oferta").fill("Outro produto");
  await expect(page.getByRole("link", {name:"Baixar texto"})).toHaveCount(0);
  await page.getByLabel("Produto ou oferta").fill("   ");
  await page.getByRole("button", {name:"Organizar briefing"}).click();
  await expect(page.getByRole("alert").filter({hasText:"nome de produto válido"})).toContainText("nome de produto válido");
  await expect(page.getByRole("link", {name:"Baixar texto"})).toHaveCount(0);
});

test("Studio supports manual copying when clipboard access fails", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async () => { throw new Error("Clipboard blocked"); } }
    });
  });
  await page.goto("/affiliate/studio?produto=Produto%20teste");
  await page.getByRole("button", {name:"Organizar briefing"}).click();
  await page.getByRole("button", {name:"Copiar briefing"}).click();
  await expect(page.getByText("Selecione e copie o texto manualmente.")).toBeVisible();
  await expect(page.getByLabel("Briefing completo")).toBeFocused();
});
