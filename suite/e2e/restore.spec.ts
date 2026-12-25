import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/** Restoring replaces the whole wedding, so it asks first and keeps the one it replaces. */
test("restoring a file asks first, and keeps a copy of what it replaced", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/settings?tab=account");
  await expect(page.getByText(/^106 guests on this device/)).toBeVisible();

  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({
    name: "settings.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  const asked = page.getByRole("dialog", { name: "Restore from this file?" });
  await expect(asked).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // Cancel is where focus lands, so Enter changes nothing.
  await page.keyboard.press("Enter");
  await expect(asked).toBeHidden();
  await expect(page.getByText(/^106 guests on this device/)).toBeVisible();

  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({
    name: "settings.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await asked.getByRole("button", { name: "Restore it" }).click();
  await expect(page.getByText(/^0 guests on this device/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Put it back" })).toBeVisible();
});
