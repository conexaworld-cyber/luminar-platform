import { expect, test } from "@playwright/test";

test("official home preserves the approved visual entry points and local routes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Luminar/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Planos" }).first()).toHaveAttribute("href", "/planos");
  await expect(page.getByRole("link", { name: "Seller", exact: true }).first()).toHaveAttribute("href", "/seller");
  await expect(page.getByRole("link", { name: "Afiliados", exact: true }).first()).toHaveAttribute("href", "/affiliate/official");
  await expect(page.locator('a[href*="claude.ai/artifact"]')).toHaveCount(0);
  await expect(page.locator("video source").first()).toHaveAttribute("src", "/official/landing/hero.mp4");
});

test("visitor can access the existing registration then the official login", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Cadastre-se grátis" }).click();
  await expect(page.getByRole("heading", { name: "Crie sua conta na Luminar." })).toBeVisible();
  await page.getByRole("link", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Boas-vindas à Luminar" })).toBeVisible();
});

test("official landing remains usable without horizontal overflow on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Luminar/ }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});

test("plans preserve the two audiences and never initiate a payment", async ({ page }) => {
  await page.goto("/planos");
  await expect(page.getByRole("heading", { name: "Escolha seu plano" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Afiliado" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Vendedor" }).click();
  await expect(page.locator("[data-a][data-v]").first()).toHaveText("29,90");
  await page.getByRole("button", { name: "Falar com especialista" }).first().click();
  await expect(page.getByRole("status")).toContainText("Nenhum pagamento foi iniciado");
});

test("official dashboard preview never displays simulated account or enables real catalog", async ({ page }) => {
  await page.goto("/affiliate/official");
  await expect(page.getByRole("heading", { name: "Boas-vindas à Luminar" })).toBeVisible();
  await expect(page.getByText("exemplo@luminar.com")).toHaveCount(0);
  await expect(page.getByText("Sem fonte conectada")).toHaveCount(4);
  await page.getByRole("button", { name: "Ver produtos" }).first().click();
  await expect(page.getByRole("heading", { name: "Produtos" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Buscar produto" })).toBeDisabled();
  await expect(page.getByRole("status")).toContainText("Busca oficial não habilitada");
});
