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
  const coming = page.getByRole("region", { name: "Coming up" });
  await expect(coming.getByRole("listitem")).toHaveCount(4);
  await expect(coming.getByRole("listitem").first()).toContainText("late");
});
