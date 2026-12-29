import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

test("a bar, dance floor and DJ booth go into the room from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await seedExampleWedding(page);
  await page.goto("/seating");
  const open = page.getByRole("button", { name: "Bar & dancing" });
  for (const name of ["Add a dance floor", "Add a bar", "Add a DJ booth"]) {
    await open.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name }).focus();
    await page.keyboard.press("Enter");
  }
  // The stored zones: "Bar" is also a link in the header.
  await expect
    .poll(async () => Object.values((await storedDocument(page)).seating.zones ?? {}).map((z) => (z as { label: string }).label))
    .toEqual(["Dance floor", "Bar", "DJ booth"]);
  await open.click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  if (process.env["SHOT"]) await page.screenshot({ path: process.env["SHOT"] });
});
