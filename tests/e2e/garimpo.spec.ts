import { expect, test } from "@playwright/test";

test("Affiliate hub opens the Shopee Garimpo entry", async ({ page }) => {
  await page.goto("/affiliate/tools");
  await page.getByRole("link", { name: "Abrir prévia do Garimpo" }).click();
  await expect(page).toHaveURL(/\/affiliate\/shopee\/garimpo$/);
  await expect(page.getByRole("heading", { name: "Garimpo de produtos" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navegação do ambiente" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Garimpo Shopee" })).toHaveAttribute("aria-current", "page");
});

test("Shopee Garimpo explains missing integration without inventing metrics", async ({ page }) => {
  await page.goto("/affiliate/shopee/garimpo");
  await expect(page.getByRole("heading", { name: "Garimpo de produtos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A conexão oficial ainda não está configurada" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "O que vamos analisar" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Busca oficial em validação" })).toBeVisible();
  await expect(page.getByLabel("Nome do produto")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Buscar produtos" })).toHaveCount(0);
  await expect(page.getByText(/Nenhuma consulta será iniciada e nenhum crédito será consumido/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vendas recentes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comissão" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Concorrência" })).toBeVisible();
  await expect(page.getByText("Nenhuma consulta ou métrica está sendo simulada nesta tela.")).toBeVisible();
  await expect(page.getByText(/R\\$\\s?\\d/)).toHaveCount(0);
});

test("Shopee Garimpo fits a narrow mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/affiliate/shopee/garimpo");
  await expect(page.getByRole("heading", { name: "Garimpo de produtos" })).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalOverflow).toBe(false);
});

test("Studio receives an editable product name without generation", async ({ page }) => {
  await page.goto("/affiliate/studio?produto=Fone%20%26%20cabo");
  const product = page.getByLabel("Produto ou oferta");
  await expect(product).toHaveValue("Fone & cabo");
  await product.fill("Fone revisado");
  await page.getByRole("button", { name: "Organizar briefing" }).click();
  await expect(page.getByRole("heading", { name: "Fone revisado" })).toBeVisible();
  await expect(page.getByText(/Nenhuma imagem ou vídeo será gerado/)).toBeVisible();
  await page.goto("/affiliate/studio?produto=um&produto=dois");
  await expect(page.getByLabel("Produto ou oferta")).toHaveValue("");
});

test("Affiliate account preparation opens only official instructions, never asks for a secret", async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto("/affiliate/shopee/garimpo");
  await page.getByText("Preparar conta de afiliado Shopee",{exact:true}).click();
  const official=page.getByRole("link",{name:"Abrir Open API da Shopee"});
  await expect(official).toBeVisible();
  await expect(official).toHaveAttribute("href","https://affiliate.shopee.com.br/open_api");
  await expect(official).toHaveAttribute("rel","noopener noreferrer");
  await expect(page.getByRole("link",{name:"solicite acesso à Shopee"})).toHaveAttribute("href","https://help.shopee.com.br/portal/webform/bbce78695c364ba18c9cbceb74ec9091");
  await expect(page.getByText(/Não envie senhas ou chaves da API por mensagens/)).toBeVisible();
  await expect(page.locator("input[type=password]")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Gerar link de afiliado"})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
