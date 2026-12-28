import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

test("a card put away on the overview stays away after a reload, and Customise brings it back", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/");
  const areas = page.getByRole("region", { name: "Where things stand" });
  await expect(areas.getByRole("link", { name: /^Bar/ })).toBeVisible();

  await areas.getByRole("button", { name: "Customise" }).click();
  await areas.getByRole("checkbox", { name: "Bar" }).uncheck();
  await expect(areas.getByRole("link", { name: /^Bar/ })).toHaveCount(0);

  await page.reload();
  await expect(areas.getByRole("link", { name: /^Money/ })).toBeVisible();
  await expect(areas.getByRole("link", { name: /^Bar/ })).toHaveCount(0);

  await areas.getByRole("button", { name: "Customise" }).click();
  await areas.getByRole("checkbox", { name: "Bar" }).check();
  await expect(areas.getByRole("link", { name: /^Bar/ })).toBeVisible();
});

test("the overview lists the next tasks, late ones first", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2028-02-20T10:00:00Z"));
  await seedExampleWedding(page);
  await page.goto("/");
  const coming = page.getByRole("region", { name: "Waiting for you" });
  await expect(coming.getByRole("listitem")).toHaveCount(4);
  await expect(coming.getByRole("listitem").first()).toContainText("late");
});

test("the overview leads to the page of private links, reachable by keyboard", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/");
  await page.getByText("Set up and share").press("Enter");
  const link = page.getByRole("link", { name: "Your private links, and which are on" });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/tab=links/);
  await expect(page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Links" })).toHaveAttribute("aria-current", "page");
});

test("the next step can be given to somebody with a day, by keyboard, and lands on the Checklist", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2028-02-20T10:00:00Z"));
  await seedExampleWedding(page);
  await page.goto("/");
  const next = page.getByRole("region", { name: "Next" });
  await expect(page.getByRole("list", { name: "Done so far" })).toContainText("97 seated");

  await next.getByText("Who will do it, and when?").press("Enter");
  await next.getByLabel("Done by").fill("2028-03-01");
  expect((await new AxeBuilder({ page }).include('section[aria-label="Next"]').analyze()).violations).toEqual([]);
  await next.getByRole("button", { name: "Add to checklist" }).press("Enter");

  await expect(next).toContainText("by 1 March 2028");
  await next.getByRole("link", { name: "Checklist" }).click();
  await expect(page.locator('li[data-charis^="job:next-"]')).toHaveCount(1);
});

test("on a phone the figures are on the first screen, two across", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page);
  await page.goto("/");
  const cards = page.getByRole("region", { name: "Where things stand" }).getByRole("listitem");
  const [first, second] = [await cards.nth(0).boundingBox(), await cards.nth(1).boundingBox()];
  expect(first!.y).toBeLessThan(844);
  // Beside, not below. The cards rise in one after another, so their tops are not exactly level.
  expect(second!.x).toBeGreaterThan(first!.x + first!.width - 1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
