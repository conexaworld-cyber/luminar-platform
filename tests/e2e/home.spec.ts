import { expect, test } from "@playwright/test";

test("official home preserves the approved visual entry points and local routes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Luminar/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Planos" }).first()).toHaveAttribute("href", "/planos");
  await expect(page.getByRole("link", { name: "Seller", exact: true }).first()).toHaveAttribute("href", "#our-story");
  await expect(page.getByRole("link", { name: "Afiliados", exact: true }).first()).toHaveAttribute("href", "#collective");
  await expect(page.locator('a[href*="claude.ai/artifact"]')).toHaveCount(0);
  await expect(page.locator("video source").first()).toHaveAttribute("src", "/official/landing/hero.mp4");
});

test("visitor follows official landing, login and registration routes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Cadastre-se grátis" }).click();
  await expect(page.getByRole("heading", { name: "Boas-vindas à Luminar" })).toBeVisible();
  await page.getByRole("button", { name: "Problemas para entrar?" }).click();
  await page.getByRole("link", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Crie sua conta na Luminar." })).toBeVisible();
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
  await expect(page.getByRole("status")).toContainText("o contato com especialista estará disponível em breve");
});

test("official dashboard preserves all prototype panels in a labeled local demo", async ({ page }) => {
  await page.goto("/affiliate/official");
  await expect(page).toHaveURL(/affiliate\/official\/demo/);
  await expect(page.getByRole("heading", { name: "Boas-vindas à Luminar" })).toBeVisible();
  await expect(page.locator(".side").getByText("Prévia demonstrativa")).toBeVisible();
  await page.getByRole("link", { name: "Ver produtos" }).first().click();
  await expect(page.getByRole("heading", { name: "Produtos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Catálogo real indisponível nesta prévia" })).toBeVisible();
  await expect(page.locator("#pbody .prod")).toHaveCount(0);
  await page.getByRole("link", { name: "Estúdio", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Estúdio" })).toBeVisible();
  await page.getByRole("button", { name: "Minha conta", exact: true }).click();
  await page.getByRole("link", { name: "Sair", exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
});



test("updated dashboard demo switches modes and keeps the credit popover isolated", async ({ page }) => {
  await page.goto("/affiliate/official");
  await page.locator(".side").getByRole("button", { name: "Vendedor", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sua loja hoje" })).toBeVisible();
  await expect(page.locator(".side").getByRole("button", { name: "Vendedor", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Minha conta", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Minha conta e créditos" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Minha conta e créditos" })).toBeHidden();
  await page.locator(".side").getByRole("button", { name: "Afiliado", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Boas-vindas à Luminar" })).toBeVisible();
  await page.locator(".side").getByRole("link", { name: "Produtos", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Catálogo real indisponível nesta prévia" })).toBeVisible();
  await expect(page.locator("#pbody .prod")).toHaveCount(0);
});

test("official login is the single entry to the isolated dashboard, without fake credentials", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Entrar", exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("link", { name: "Entrar no app" }).click();
  await expect(page).toHaveURL(/\/affiliate\/official\/demo$/);
  await expect(page.getByRole("heading", { name: "Boas-vindas à Luminar" })).toBeVisible();
  await page.getByRole("button", { name: "Minha conta", exact: true }).click();
  await page.getByRole("link", { name: "Sair", exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
});

test("legacy affiliate entry and feature links resolve to the official dashboard", async ({ page }) => {
  await page.goto("/affiliate?tab=produtos");
  await expect(page).toHaveURL(/\/affiliate\/official\/demo#produtos$/);
  await expect(page.getByRole("heading", { name: "Produtos" })).toBeVisible();
  await page.goto("/login?tab=carteira");
  await page.getByRole("link", { name: "Entrar no app" }).click();
  await expect(page).toHaveURL(/\/affiliate\/official\/demo#carteira$/);
  await page.goto("/affiliate?tab=https%3A%2F%2Fexample.invalid");
  await expect(page).toHaveURL(/\/affiliate\/official\/demo$/);
});
