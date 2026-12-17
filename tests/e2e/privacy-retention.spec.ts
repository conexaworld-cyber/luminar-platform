import { expect, test } from "@playwright/test";

test("retention policy review console stays unavailable while Auth is disabled", async ({ page }) => {
  await page.goto("/admin/retention");
  await expect(page.getByRole("heading", { name: "Governança de retenção" })).toBeVisible();
  await expect(page.getByText("Autenticação desativada")).toBeVisible();
  await expect(page.getByText(/não permite registrar decisões/i)).toBeVisible();
  await expect(page.getByRole("button")).toHaveCount(0);
  await expect(page.locator("form")).toHaveCount(0);
});
