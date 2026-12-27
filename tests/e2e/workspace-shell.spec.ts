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
  await expect(page).toHaveURL(/\/affiliate\/official\/demo$/);
  await expect(page.getByRole("heading", { name: "Boas-vindas à Luminar" })).toBeVisible();
});

test("Affiliate workspace exposes the Shopee preview without claiming a live integration", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/affiliate/tools");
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
  await page.goto("/affiliate/tools");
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


test("Seller overview highlights the catalog as the first workspace action", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/seller");
  await expect(page.getByText("Hub de vendedores")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Seu ambiente está sendo preparado" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir catálogo Seller" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Catálogo de produtos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pedidos" })).toBeVisible();
  await expect(page.getByText("Em breve")).toHaveCount(4);
});

test("Affiliate overview presents the Garimpo as a preview and keeps future tools clearly marked", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/affiliate/tools");
  await expect(page.getByText("Hub de afiliados")).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir prévia do Garimpo" })).toBeVisible();
  await expect(page.locator("#garimpo").getByText("Prévia de interface", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Campanhas" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Estúdio de conteúdo" })).toBeVisible();
  await expect(page.getByText("Em breve")).toHaveCount(4);
});

test("workspace overview keeps the main content usable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/seller");
  await expect(page.getByRole("heading", { name: "Luminar Seller" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abrir catálogo Seller" })).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalOverflow).toBe(false);
  await page.goto("/affiliate/tools");
  await expect(page.getByRole("link", { name: "Abrir prévia do Garimpo" })).toBeVisible();
  const affiliateHasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(affiliateHasHorizontalOverflow).toBe(false);
});


test("Affiliate content studio organizes a local brief without invoking generation services", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/affiliate/studio");
  await expect(page.getByRole("heading", { name: "Estúdio de conteúdo" })).toBeVisible();
  await expect(page.getByText("Planejamento disponível · geração em preparação")).toBeVisible();
  await page.getByLabel(/Produto ou oferta/).fill("Organizador de cozinha");
  await page.getByLabel("Benefício que merece destaque").fill("Aproveita melhor o espaço e deixa os utensílios acessíveis.");
  await page.getByRole("button", { name: /Organizar briefing/ }).click();
  await expect(page.getByRole("heading", { name: "Organizador de cozinha" })).toBeVisible();
  await expect(page.getByText("Vídeo vertical · roteiro sugerido de 8 segundos · 9:16", { exact: true })).toBeVisible();
  await expect(page.getByText("0–2s", { exact: true })).toBeVisible();
  await expect(page.getByText("2–6s", { exact: true })).toBeVisible();
  await expect(page.getByText("6–8s", { exact: true })).toBeVisible();
  await expect(page.getByText("Estrutura editorial, sem geração por IA nem arquivo de mídia final.", { exact: true })).toBeVisible();
});

test("Affiliate content studio remains usable on mobile without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/affiliate/studio");
  await expect(page.getByRole("heading", { name: "Estúdio de conteúdo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Imagem Peça estática" })).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalOverflow).toBe(false);
});

for (const [path, label] of [["/seller", "API Seller pendente"], ["/affiliate/tools", "API oficial em validação"]]) {
  test(`only Shopee offers a marketplace entry on ${path}`, async ({ page }) => {
    await page.goto(path);
    const channels = page.locator("#marketplaces");
    await expect(channels.getByText(label, { exact: true })).toBeVisible();
    await expect(channels.getByText("Em breve", { exact: true })).toHaveCount(4);
    await expect(channels.getByRole("link")).toHaveCount(1);
    await expect(channels.getByRole("link")).toHaveAttribute("href",
      path === "/seller" ? "/seller/products" : "/affiliate/shopee/garimpo");
  });
}
