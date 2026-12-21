import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/* The example's day is 1 June 2028. */
test("after the day, the front page offers the wrapped, and its pictures can be saved", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2028-06-03T10:00:00Z"));
  await seedExampleWedding(page);
  await page.goto("/");
  await page.getByRole("link", { name: "See your wedding, wrapped" }).click();
  await expect(page).toHaveURL(/\/wrapped$/);

  const first = page.getByRole("img", { name: /^Wedding wrapped: We did it/ });
  await expect(first).toBeVisible();
  await expect(first).not.toHaveAttribute("aria-label", /&/);
  await page.getByLabel("Put our names and the date on the first picture").check();
  await expect(page.getByRole("img", { name: /^Wedding wrapped: We did it .*&/ })).toBeVisible();

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Save.*Wedding wrapped/ }).click();
  expect((await download).suggestedFilename()).toBe("wedding-wrapped-1.png");
});

test("everything fits on one picture, in the shape chosen", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/wrapped");
  const all = page.getByRole("img", { name: /^All the figures, as a story/ });
  await expect(all).toBeVisible();
  await page.getByLabel("Square post").check();
  await expect(page.getByRole("img", { name: /^All the figures, as a square post/ })).toHaveJSProperty("height", 1080);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Save .*everything on one picture/ }).click();
  expect((await download).suggestedFilename()).toBe("wedding-wrapped-all-square.png");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("before the day, the front page does not offer it", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2028-05-01T10:00:00Z"));
  await seedExampleWedding(page);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "See your wedding, wrapped" })).toHaveCount(0);
});
