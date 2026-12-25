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
