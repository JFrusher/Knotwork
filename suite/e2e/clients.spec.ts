import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/*
 * Clients live on the account, so their routes are answered here. What is worth
 * holding: an enquiry can be noted and read back, and the panel passes axe.
 */
test("an enquiry is noted, listed and opened again", async ({ page }) => {
  const clients: Array<{ id: string }> = [];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => {
    if (route.request().method() === "PUT") clients.push(route.request().postDataJSON() as { id: string });
    return route.fulfill({ json: { clients } });
  });

  await page.goto("/weddings");
  await page.getByRole("button", { name: "New enquiry" }).click();
  const panel = page.getByRole("dialog", { name: "New enquiry" });
  await panel.getByLabel("Names").fill("Gus and Hal");
  await panel.getByLabel("Your notes").fill("Met in December");
  await panel.getByLabel("New to-do").fill("Send the brochure");
  await panel.getByRole("button", { name: "Add to-do" }).click();
  const report = await new AxeBuilder({ page }).include("dialog[open]").analyze();
  expect(report.violations).toEqual([]);
  await panel.getByRole("button", { name: "Save" }).click();

  const list = page.getByRole("region", { name: "Enquiries" });
  await expect(list).toContainText("Gus and Hal");
  await list.getByRole("button", { name: "Open record" }).click();
  await expect(page.getByRole("dialog").getByLabel("Your notes")).toHaveValue("Met in December");
  await expect(page.getByRole("dialog").getByLabel("Send the brochure")).not.toBeChecked();
});
