import { expect, test } from "@playwright/test";

/*
 * How far Charis comes in is each person's own choice, kept on this device.
 */

test("a choice for Charis is kept on this device, and she cannot change what she cannot read", async ({ page }) => {
  await page.goto("/settings?tab=charis");
  const main = page.getByRole("main");

  await main.getByRole("radio", { name: /^Chat only/ }).check();
  // At Chat only she changes nothing, so there is nothing to allow.
  await expect(main.getByRole("checkbox", { name: "Charis may change Seating" })).toBeDisabled();

  await main.getByRole("radio", { name: /^Nudges/ }).check();
  await main.getByRole("checkbox", { name: "Charis reads Money" }).uncheck();
  await expect(main.getByRole("checkbox", { name: "Charis may change Money" })).toBeDisabled();

  await page.reload();
  await expect(main.getByRole("radio", { name: /^Nudges/ })).toBeChecked();
  await expect(main.getByRole("checkbox", { name: "Charis reads Money" })).not.toBeChecked();

  // Off: nothing more to choose.
  await main.getByRole("radio", { name: /^Off/ }).check();
  await expect(main.getByRole("checkbox", { name: "Charis reads Guests" })).toHaveCount(0);
});
