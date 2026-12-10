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

test("the complete group-shot list copies as readable text", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seedExampleWedding(page);
  for (const route of ["/group-shots", "/calculators/family-photos"]) {
    await page.goto(route);
    await page.getByRole("button", { name: "Copy as text" }).click();
    await expect(page.getByText("Copied — paste the list into a group chat.", { exact: true })).toBeVisible();

    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain("Group shots — Alex & Sam");
    expect(copied).toContain("The couple");
    expect(copied).toContain("1. The couple, alone — Alex Morgan, Sam Reyes");
    expect(copied).toContain("3. Alex with their parents — Alex Morgan, Helen Morgan, David Morgan");
  }
});

test("the group-shot list explains when clipboard access is refused", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async () => { throw new Error("Permission denied"); } },
    });
  });
  await seedExampleWedding(page);
  await page.goto("/group-shots");

  await page.getByRole("button", { name: "Copy as text" }).click();
  await expect(page.getByText("This browser would not copy. Select and copy the list instead.", { exact: true })).toBeVisible();
});
