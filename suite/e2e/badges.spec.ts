import { expect, test } from "@playwright/test";

test("a venue downloads its badges from the keyboard", async ({ page }) => {
  await page.goto("/venues");
  const link = page.getByRole("link", { name: "Download the badges" });
  await link.focus();
  const [download] = await Promise.all([page.waitForEvent("download"), page.keyboard.press("Enter")]);
  expect(download.suggestedFilename()).toBe("knotwork-venue-badges.zip");
});
