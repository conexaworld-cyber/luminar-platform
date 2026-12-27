import { expect, test } from "@playwright/test";

test("right scrollbar is hidden without disabling landing page scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.goto("/");
  expect(await page.locator("html").evaluate(el => getComputedStyle(el).scrollbarWidth)).toBe("none");
  await page.mouse.move(1100, 300);
  await page.mouse.wheel(0, 700);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});

test("desktop navbar scrolls independently from every region and contains wheel scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 380 });
  await page.goto("/affiliate/official");
  const side = page.locator(".side");
  await expect(side).toBeVisible();
  const dimensions = await side.evaluate(el => ({
    scroll: el.scrollHeight,
    client: el.clientHeight,
    width: getComputedStyle(el).scrollbarWidth,
    chain: getComputedStyle(el).overscrollBehaviorY,
  }));
  expect(dimensions.width).toBe("none");
  expect(dimensions.chain).toBe("contain");
  expect(dimensions.scroll).toBeGreaterThan(dimensions.client);
  expect(await page.locator("html").evaluate(el => getComputedStyle(el).scrollbarWidth)).toBe("none");
  const box = await side.boundingBox();
  if (!box) throw new Error("Sidebar not rendered");
  // Pointer inside the sidebar padding, not over an individual item.
  await page.mouse.move(box.x + 6, box.y + 100);
  await page.mouse.wheel(0, 220);
  await expect.poll(() => side.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  // Movement over the brand/nav region also scrolls the same container.
  await page.mouse.move(box.x + box.width / 2, box.y + 40);
  await page.mouse.wheel(0, -1000);
  await expect.poll(() => side.evaluate(el => el.scrollTop)).toBe(0);
  await page.mouse.wheel(0, 1500);
  await expect.poll(() => side.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.mouse.wheel(0, 1000);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  // Outside the sidebar, ordinary document scrolling still works.
  await page.mouse.move(1000, 240);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});

test("mobile bottom navigation is unchanged and page can still scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/affiliate/official");
  await expect(page.locator(".side")).toBeHidden();
  await expect(page.locator(".bottom")).toBeVisible();
  expect(await page.locator("html").evaluate(el => getComputedStyle(el).scrollbarWidth)).toBe("none");
});

test("sticky dashboard header compacts and restores without affecting its action", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.goto("/affiliate/official");
  const header = page.locator(".topbar");
  const brand = header.locator(".home");
  const title = header.locator("#crumb");
  const action = header.getByRole("button", { name: "Gerar link" });
  await expect(brand).toBeVisible();
  await expect(title).toHaveText("Início");
  await expect(header.getByText("Dados de exemplo")).toHaveCount(0);
  const initialHeight = (await header.boundingBox())!.height;
  const buttonHeight = (await action.boundingBox())!.height;
  await page.mouse.move(1050, 400);
  await page.mouse.wheel(0, 550);
  await expect(header).toHaveAttribute("data-compact", "");
  await expect(brand).toBeHidden();
  await expect(title).toHaveText("Início");
  await expect(header.getByRole("button", { name: "Voltar ao topo" })).toBeVisible();
  await expect.poll(async () => (await header.boundingBox())!.height).toBeLessThan(initialHeight);
  await expect.poll(async () => (await action.boundingBox())!.height).toBeLessThan(buttonHeight);
  await action.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.mouse.move(1050, 400);
  await page.mouse.wheel(0, -2000);
  await expect(header).not.toHaveAttribute("data-compact", "");
  await expect(brand).toBeVisible();
  await expect.poll(async () => (await header.boundingBox())!.height).toBe(initialHeight);
});

test.describe("mobile compact header", () => {
  test.use({ hasTouch: true });
  test("compact header keeps the title and touch target on mobile with reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/affiliate/official");
  const header = page.locator(".topbar");
  await expect(header.locator("#crumb")).toHaveText("Início");
  await expect(page.locator(".demo-mobile-note")).toBeVisible();
  await page.mouse.move(200, 300);
  await page.mouse.wheel(0, 500);
  await expect(header).toHaveAttribute("data-compact", "");
  await expect(header.locator(".home")).toBeHidden();
  await expect(header.locator("#crumb")).toHaveText("Início");
  expect(await header.locator(".topbar-in").evaluate(el => getComputedStyle(el).transitionDuration)).toBe("0s");
  expect((await header.getByRole("button", { name: "Gerar link" }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(page.locator(".bottom")).toBeVisible();
});
});

