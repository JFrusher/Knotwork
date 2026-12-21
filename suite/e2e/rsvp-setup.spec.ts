import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/*
 * Asking guests to reply is a short process like Seating's. With no account
 * (as in the e2e build) the panel says so plainly instead of offering a link
 * that could not live anywhere; it is still reached and left by keyboard and
 * has no axe violations.
 */
test("the reply panel opens from Guests, says what it needs, and closes with Escape", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");

  const open = page.getByRole("button", { name: "Ask guests to reply" });
  await open.focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "Ask guests to reply" });
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("need accounts");

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(open).toBeFocused();
});
