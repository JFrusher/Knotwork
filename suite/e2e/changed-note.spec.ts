import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/*
 * A couple who already had guests is told the page changed, can say what they
 * think, and is not told again once they close it.
 */
test("a returning couple is told the Guests page changed, once closed", async ({ page }) => {
  // Without the example mark it is somebody's own wedding.
  await seedExampleWedding(page, undefined, { exampleWedding: false });
  await page.goto("/guests");

  const note = page.getByRole("region", { name: "We’ve improved the Guests page" });
  await expect(note).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await note.getByRole("button", { name: "Tell us what you think" }).press("Enter");
  await expect(page.getByRole("dialog", { name: "What do you think of the new page?" })).toBeVisible();
  await page.keyboard.press("Escape");

  await note.getByRole("button", { name: "Got it" }).press("Enter");
  await expect(note).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Guests" })).toBeVisible();
  await expect(note).toBeHidden();
});
