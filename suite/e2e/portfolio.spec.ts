import { expect, test } from "@playwright/test";

test("the merge checks can be tried from the keyboard", async ({ page }) => {
  await page.goto("/portfolio");
  await page.getByRole("button", { name: "Send a broken change" }).press("Enter");
  await expect(page.getByText("Stopped here. Nothing merges.")).toBeVisible();
  await page.getByRole("button", { name: "Send a good change" }).press("Enter");
  await expect(page.getByText("Merged. Released on Monday.")).toBeVisible();
});

test("search engines can find the portfolio, and the app does not link to it", async ({ page, request }) => {
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/portfolio</loc>");
  for (const path of ["/", "/about"]) {
    await page.goto(path);
    await expect(page.locator('a[href="/portfolio"]')).toHaveCount(0);
  }
});

test("on a phone nothing pushes the page sideways", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/portfolio");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
