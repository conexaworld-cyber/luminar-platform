import { expect, test } from "@playwright/test";

test("Seller workspace exposes the shared shell and truthful connection states", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/seller");
  await expect(page.getByRole("heading", { name: "Luminar Seller" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navegação do ambiente" })).toBeVisible();
  await expect(page.getByText("Modo de prévia")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Escolha um marketplace" })).toBeVisible();
  await expect(page.getByText("API Seller pendente")).toBeVisible();
  await expect(page.getByText("Em breve", { exact: true })).toHaveCount(4);
  await expect(page.getByRole("link", { name: /Amazon|Mercado Livre|SHEIN|AliExpress/ })).toHaveCount(0);
  await expect(page.getByText("Nenhum conector foi apresentado como conectado.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir catálogo Seller" })).toBeVisible();
});

test("workspace navigation opens the catalog and switches hubs", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/seller");
  await page.getByRole("link", { name: "Produtos", exact: true }).click();
  await expect(page).toHaveURL(/\/seller\/products$/);
  await expect(page.getByRole("heading", { name: "Catálogo de produtos" })).toBeVisible();
  await page.getByRole("link", { name: "Luminar Afiliado" }).first().click();
  await expect(page).toHaveURL(/\/affiliate$/);
  await expect(page.getByRole("heading", { name: "Luminar Afiliado" })).toBeVisible();
});

test("Affiliate workspace exposes the Shopee preview without claiming a live integration", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/affiliate");
  await expect(page.getByRole("heading", { name: "Ferramentas do Afiliado" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir prévia do Garimpo" })).toBeVisible();
  await expect(page.getByText("API oficial em validação").first()).toBeVisible();
  await expect(page.getByText("Em breve", { exact: true })).toHaveCount(4);
  await expect(page.getByRole("link", { name: /Amazon|Mercado Livre|SHEIN|AliExpress/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Abrir prévia do Garimpo" }).click();
  await expect(page).toHaveURL(/\/affiliate\/shopee\/garimpo$/);
  await expect(page.getByRole("heading", { name: "Garimpo de produtos" })).toBeVisible();
  await expect(page.getByText("Preparando integração")).toBeVisible();
});

test("mobile workspace navigation is usable without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/affiliate");
  await page.getByText("Menu", { exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Navegação do ambiente" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Garimpo Shopee" })).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalOverflow).toBe(false);
});

test("preview workspaces keep account actions in preview mode", async ({ page }) => {
  await page.goto("/seller");
  await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sair da conta" })).toHaveCount(0);
});

test("login explains when the current browser session has ended", async ({ page }) => {
  await page.goto("/login?status=signed-out");
  await expect(page.getByRole("status")).toHaveText("Você saiu da sua conta neste navegador.");
});
