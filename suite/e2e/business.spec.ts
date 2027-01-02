import { expect, test } from "@playwright/test";

test("a visitor to the business side is asked to sign in, by keyboard, with none of the couple's tools", async ({ page }) => {
  await page.goto("/business");
  await expect(page.getByRole("link", { name: "Seating" })).toHaveCount(0);
  await page.getByRole("link", { name: "Sign in" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/business\/sign-in$/);
});

test("a sign-in that failed says so on the business side", async ({ page }) => {
  await page.goto("/business?signin=failed");
  await expect(page.getByText("That link did not sign you in.")).toBeVisible();
});
