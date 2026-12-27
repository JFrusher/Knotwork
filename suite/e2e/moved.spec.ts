import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("an old address says where the site moved", async ({ page }) => {
  // vercel.app is HTTPS only in the browser, so serve the local build under the old name by interception.
  const old = "https://knotwork-suite.vercel.app";
  await page.route(`${old}/**`, async (route) => {
    const url = route.request().url().replace(old, "http://localhost:3100");
    await route.fulfill({ response: await route.fetch({ url }) });
  });
  await page.goto(`${old}/guests`);
  const notice = page.getByRole("region", { name: "Knotwork has moved" });
  await expect(notice.getByRole("link", { name: "knotwork.frusher.co.uk" })).toHaveAttribute("href", "https://knotwork.frusher.co.uk");
  await expect(notice.getByRole("link", { name: "Settings" })).toBeVisible();
  expect((await new AxeBuilder({ page }).include("#main section").analyze()).violations).toEqual([]);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("the current address has no notice", async ({ page }) => {
  await page.goto("/guests");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Knotwork has moved" })).toHaveCount(0);
});
