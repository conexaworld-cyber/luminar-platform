import { expect, test } from "@playwright/test";

test("home presents both Luminar hubs", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Mais clareza para encontrar oportunidades/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Luminar Seller" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Luminar Afiliado" })).toBeVisible();
});