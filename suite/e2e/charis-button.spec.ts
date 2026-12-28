import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

// The button is smaller on a phone than on a laptop: the mark has to shrink with it, not be cut off.
for (const [screen, width, height] of [["phone", 390, 844], ["laptop", 1280, 800]] as const) {
  test(`on a ${screen} the whole Charis mark is inside its button`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seedExampleWedding(page);
    await page.goto("/bar");
    const button = page.getByRole("button", { name: /^Ask Charis/ });
    const size = (element: Element) => [element.clientWidth, element.clientHeight];
    await expect(button.locator("svg")).toBeVisible();
    expect(await button.locator("svg").evaluate((svg) => [svg.getBoundingClientRect().width, svg.getBoundingClientRect().height].map(Math.round))).toEqual(await button.evaluate(size));
  });
}
