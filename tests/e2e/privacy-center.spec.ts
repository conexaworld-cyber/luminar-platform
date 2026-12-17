import { expect, test } from "@playwright/test";

test("privacy center explains deletion review and pending retention decisions", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Privacidade e seus dados" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Antes de solicitar exclusão" })).toBeVisible();
  await expect(page.getByText("Conta e perfil", { exact: true })).toBeVisible();
  await expect(page.getByText("Workspaces e vínculos", { exact: true })).toBeVisible();
  await expect(page.getByText(/10 categorias\. Todas aguardam revisão jurídica/)).toBeVisible();
  await expect(page.getByText(/não encerra sua conta nem apaga dados/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /excluir conta|apagar dados/i })).toHaveCount(0);
});

test("privacy center clearly explains that request intake is disabled while Auth is off", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByText("Central em preparação")).toBeVisible();
  await expect(page.getByText("Nenhum dado foi enviado.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ir para a área de acesso" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Registrar solicitação" })).toHaveCount(0);
});

test("personal data export endpoint stays unavailable while Auth is disabled", async ({ request }) => {
  const response = await request.get("/api/privacy/export");
  expect(response.status()).toBe(503);
  expect(response.headers()["cache-control"]).toContain("no-store");
});
