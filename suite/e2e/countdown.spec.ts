import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/* The example's day is 1 June 2028. The last week glows; the day itself says Today. */
test.use({ timezoneId: "UTC" });
for (const [now, glows, label] of [
  ["2028-05-12T10:00:00Z", false, "20 days out"],
  ["2028-05-29T10:00:00Z", true, "3 days out"],
  ["2028-06-01T10:00:00Z", true, "the day itself"],
] as const) {
  test(`${label}, the countdown ${glows ? "glows" : "is still"}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(now));
    await seedExampleWedding(page);
    await page.goto("/");
    const number = page.locator("header [aria-hidden].font-display").last();
    await expect(number).toBeVisible();
    await expect(number).toHaveClass(glows ? /glow/ : /^((?!glow).)*$/);
    if (label === "the day itself") await expect(number).toHaveText("Today");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
