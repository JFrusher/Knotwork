import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

test("the example wedding's links to the made-up venue, planner and supplier are reached by keyboard", async ({ page }) => {
  await seedExampleWedding(page, undefined, { exampleWedding: true });
  await page.goto("/");
  const banner = page.getByRole("region", { name: "Example wedding" });
  for (const name of ["The venue’s page", "The planner’s page", "The caterer’s card", "What the caterer is sent"]) {
    const link = banner.getByRole("link", { name });
    await link.focus();
    await expect(link).toBeFocused();
    await expect(link).toHaveAttribute("target", "_blank");
  }
});
