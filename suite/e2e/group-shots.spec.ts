import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/*
 * The example wedding is a `.knotwork.json` export made before the folders
 * were named after the tool. Its shot list opens as it was saved.
 */
test("a wedding exported before the rename opens with its shot list", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/group-shots");
  await expect(page.getByText("The couple, alone")).toBeVisible();
  await expect(page.getByText("Alex with their parents")).toBeVisible();
});

test("a partner can have two people down as mother", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/group-shots");
  await page.getByRole("button", { name: /who.s who/i }).click();
  // The example has Alex's mother named; the box to add another is still there.
  const mother = page.locator("section", { has: page.getByRole("heading", { name: "Alex’s mother" }) });
  await expect(mother.getByPlaceholder("Search guests…")).toBeVisible();
});

test("the first shot is already open", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/group-shots");
  await expect(page.getByText("Add a shot on the left")).toHaveCount(0);
  await expect(page.locator('[data-tour="groupshots.panel"] input').first()).toBeVisible();
});

test("a shot just added is the one that is open, so typing does not rename the first", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/group-shots");
  const label = page.locator('[data-tour="groupshots.panel"] input').first();
  const before = await label.inputValue();
  await page.getByRole("button", { name: "Add shot" }).first().press("Enter");
  await expect(label).toHaveValue("");
  await label.fill("College friends");
  await page.getByRole("button", { name: new RegExp(`^1\\. `) }).press("Enter");
  await expect(label).toHaveValue(before);
});
