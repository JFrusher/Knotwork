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
  // Unsaved work is not lost to a stray key.
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  const report = await new AxeBuilder({ page }).include("dialog[open]").analyze();
  expect(report.violations).toEqual([]);
  await panel.getByRole("button", { name: "Save" }).click();

  const list = page.getByRole("region", { name: "Enquiries and others" });
  await expect(list).toContainText("Gus and Hal");
  await list.getByRole("button", { name: "Open record" }).click();
  await expect(page.getByRole("dialog").getByLabel("Your notes")).toHaveValue("Met in December");
  await expect(page.getByRole("dialog").getByLabel("Send the brochure")).not.toBeChecked();
});

test("a save that is refused keeps the panel and says why; a to-do left in the box is saved", async ({ page }) => {
  let refuse = true;
  const saved: Array<{ content: { todos: Array<{ text: string }> } }> = [];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => {
    if (route.request().method() !== "PUT") return route.fulfill({ json: { clients: [] } });
    if (refuse) return route.fulfill({ status: 500, json: { error: "Something went wrong. Please try again." } });
    saved.push(route.request().postDataJSON() as (typeof saved)[number]);
    return route.fulfill({ json: {} });
  });

  await page.goto("/weddings");
  await page.getByRole("button", { name: "New enquiry" }).click();
  const panel = page.getByRole("dialog", { name: "New enquiry" });
  await panel.getByLabel("Names").fill("Gus and Hal");
  await panel.getByLabel("New to-do").fill("Send the brochure");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Something went wrong. Please try again.");
  await expect(panel.getByLabel("Names")).toHaveValue("Gus and Hal");

  refuse = false;
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel).toBeHidden();
  expect(saved[0]!.content.todos.map((t) => t.text)).toEqual(["Send the brochure"]);
});
