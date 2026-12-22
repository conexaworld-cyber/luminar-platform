import { expect, test } from "@playwright/test";

test("Seller can open the product catalog from the shared navigation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/seller");
  await page.getByRole("link", { name: "Produtos", exact: true }).click();
  await expect(page).toHaveURL(/\/seller\/products$/);
  await expect(page.getByRole("heading", { name: "Catálogo de produtos" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Produtos", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Catálogo indisponível neste ambiente" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tentar novamente" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Exportar CSV" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Importar CSV" })).toHaveCount(0);
});

test("catalog search and status filters respond without creating fake products", async ({ page }) => {
  await page.goto("/seller/products");
  const search = page.getByRole("searchbox", { name: "Buscar produtos" });
  await search.fill("produto inexistente");
  await expect(page.getByRole("heading", { name: "Nenhum produto corresponde aos filtros atuais" })).toBeVisible();
  await expect(page.getByText("0 resultados")).toBeVisible();
  const inactiveButton = page.getByRole("button", { name: "Inativos" });
  await inactiveButton.click();
  await expect(inactiveButton).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Limpar filtros" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Limpar filtros" }).first().click();
  await expect(search).toHaveValue("");
  await expect(page.getByRole("heading", { name: "Seu catálogo ainda está vazio" })).toBeVisible();
});

test("catalog layout is usable on mobile without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/seller/products");
  await expect(page.getByRole("heading", { name: "Catálogo de produtos" })).toBeVisible();
  await page.getByText("Menu", { exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Navegação do ambiente" })).toBeVisible();
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalOverflow).toBe(false);
});

test("product details route keeps workspace access fail-closed while Auth is disabled", async ({ page }) => {
  await page.goto("/seller/products/20000000-0000-4000-8000-000000000002");
  await expect(page.getByRole("heading", { name: "Detalhes do produto" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Detalhes indisponíveis" })).toBeVisible();
  await expect(page.getByText("As operações do catálogo ainda não estão habilitadas.")).toBeVisible();
  await expect(page.getByRole("status").getByRole("link", { name: "Voltar ao catálogo" })).toBeVisible();
});


test("catalog CSV export remains protected while Auth is disabled", async ({ page }) => {
  const response = await page.request.get("/api/seller/products/export?q=Camiseta&status=active");

  expect(response.status()).toBe(403);
  expect(response.headers()["content-type"]).toContain("text/plain");
  expect(response.headers()["content-disposition"]).toBeUndefined();
});


test("Seller product editor validates GTIN and optional shipping dimensions without faking a save", async ({ page }) => {
  await page.goto("/seller/products");
  await expect(page.getByRole("heading", { name: "Catálogo indisponível neste ambiente" })).toBeVisible();
  await page.getByRole("button", { name: "Novo produto" }).click();
  await expect(page.getByRole("heading", { name: "Cadastrar produto" })).toBeVisible();

  await page.getByLabel("Nome do produto *").fill("Camiseta básica");
  const gtin = page.getByLabel("GTIN (código de barras)");
  await gtin.fill("123456");
  expect(await gtin.evaluate((element) => (element as HTMLInputElement).checkValidity())).toBe(false);
  await gtin.fill("7891234567895");

  const shippingDetails = page.locator("details").filter({ hasText: "Dimensões e peso (opcional)" });
  await shippingDetails.locator("summary").click();
  await page.getByLabel("Peso (g)").fill("350");
  await page.getByLabel("Comprimento (mm)").fill("250");
  await page.getByLabel("Largura (mm)").fill("180");
  await page.getByLabel("Altura (mm)").fill("40");

  await page.locator("form").getByRole("button", { name: "Cadastrar produto", exact: true }).click();
  await expect(page.getByRole("alert").filter({
    hasText: "As operações do catálogo ainda não estão habilitadas."
  })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cadastrar produto" })).toBeVisible();
  await expect(page.getByText("Produto cadastrado.", { exact: true })).toHaveCount(0);
});
