import { expect, test } from "@playwright/test";

test("privacy admin queue stays unavailable while Auth is disabled", async ({ page }) => {
  await page.goto("/admin/privacy");
  await expect(page.getByRole("heading", { name: "Análise de solicitações" })).toBeVisible();
  await expect(page.getByText("Autenticação desativada")).toBeVisible();
  await expect(page.getByText(/fila administrativa não está disponível/i)).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(0);
});
