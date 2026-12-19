import { expect, test } from "@playwright/test";

test("home presents both Luminar workspaces and the marketplace rollout", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Seu próximo passo começa com mais clareza/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Sua operação, em perspectiva/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Da descoberta à divulgação/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Começamos com foco/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shopee", exact: true })).toBeVisible();
  await expect(page.getByText("Em breve")).toHaveCount(4);
});

test("visitor can enter the Seller hub and return to the hub selector", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Entrar no Seller" }).click();
  await expect(page.getByRole("heading", { name: "Luminar Seller" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Escolha um marketplace" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shopee", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Luminar, página inicial" }).first().click();
  await expect(page.getByRole("heading", { name: /Seu próximo passo começa com mais clareza/ })).toBeVisible();
});

test("visitor can enter the Affiliate hub", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Entrar no Afiliado" }).click();
  await expect(page.getByRole("heading", { name: "Luminar Afiliado" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Escolha um marketplace" })).toBeVisible();
  await expect(page.getByText("Integração não conectada").first()).toBeVisible();
});

test("visitor can access the account entry screens", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Criar conta" }).first().click();
  await expect(page.getByRole("heading", { name: "Crie sua conta na Luminar." })).toBeVisible();
  await page.getByRole("link", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Entre na sua conta." })).toBeVisible();
});

test("home remains usable without horizontal overflow on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Seu próximo passo começa com mais clareza/ })).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalOverflow).toBe(false);
});
