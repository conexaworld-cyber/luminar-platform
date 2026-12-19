import { expect, test } from "@playwright/test";

test("home presents both Luminar hubs and marketplace scope", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Mais clareza para encontrar oportunidades/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Luminar Seller" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Luminar Afiliado" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Marketplaces no nosso radar" })).toBeVisible();
});

test("visitor can enter the Seller hub and return to the hub selector", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Conhecer o Seller" }).click();
  await expect(page.getByRole("heading", { name: "Luminar Seller" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Escolha um marketplace" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Shopee" })).toBeVisible();
  await page.getByRole("link", { name: "Luminar, página inicial" }).click();
  await expect(page.getByRole("heading", { name: /Mais clareza para encontrar oportunidades/ })).toBeVisible();
});

test("visitor can enter the Affiliate hub", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Conhecer o Afiliado" }).click();
  await expect(page.getByRole("heading", { name: "Luminar Afiliado" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Escolha um marketplace" })).toBeVisible();
  await expect(page.getByText("API oficial em validação")).toBeVisible();
  await expect(page.getByText("Em breve", { exact: true })).toHaveCount(4);
  await expect(page.getByRole("link", { name: "Abrir prévia do Garimpo" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Amazon|Mercado Livre|SHEIN|AliExpress/ })).toHaveCount(0);
});

test("visitor can access the account entry screens", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Crie sua conta na Luminar." })).toBeVisible();
  await page.getByRole("link", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Entre na sua conta." })).toBeVisible();
});
