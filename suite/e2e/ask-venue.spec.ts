import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

for (const [screen, width] of [["wide screen", 1440], ["phone", 390]] as const) {
  test(`on a ${screen} Seating offers to write to the venue`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seedExampleWedding(page);
    await page.goto("/seating");
    const ask = page.getByRole("link", { name: "Ask your venue for their tables" });
    await ask.focus();
    await expect(ask).toBeFocused();
    expect(decodeURIComponent((await ask.getAttribute("href"))!)).toContain("/venues");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
