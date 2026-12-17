import { expect, test } from "@playwright/test";

test("Seller workspace exposes the shared shell and truthful connection states", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/seller");
  await expect(page.getByRole("heading", { name: "Luminar Seller" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navegação do ambiente" })).toBeVisible();
  await expect(page.getByText("Modo de prévia")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Escolha um marketplace" })).toBeVisible();
  await expect(page.getByText("Integração não conectada").first()).toBeVisible();
  await expect(page.getByText("Nenhum conector foi apresentado como conectado.")).toBeVisible();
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
  await expect(page.getByText("Integração não conectada").first()).toBeVisible();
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
