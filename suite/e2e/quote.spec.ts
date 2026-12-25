import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("a client reads their quote and accepts it by name, from the keyboard", async ({ page }) => {
  const content = { kind: "quote", number: "2027-004", date: "2027-01-05", due: "", to: "Gus and Hal", lines: [{ text: "Full planning", amount: 1800 }], vat: 0, notes: "", paid: false, payLink: "", deposit: 450 };
  let accepted: unknown;
  await page.route("**/api/quote/*", async (route) => {
    if (route.request().method() === "POST") {
      accepted = route.request().postDataJSON();
      return route.fulfill({ json: {} });
    }
    await route.fulfill({ json: { content, version: 3, brand: null, acceptedName: accepted ? "Gus" : null, acceptedAt: accepted ? "2027-01-06T10:00:00Z" : null } });
  });

  await page.goto(`/quote/${"a".repeat(32)}`);
  await expect(page.getByRole("main")).toContainText("Deposit due on accepting: £450.00");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(page.getByLabel("Type your name to accept")).toHaveAttribute("autocomplete", "name");
  const answer = page.locator("[aria-live=polite]");
  await expect(answer).toBeVisible();
  await page.getByLabel("Type your name to accept").fill("Gus");
  await page.getByLabel("Type your name to accept").press("Enter");
  await expect(answer).toContainText("Accepted by Gus on 6 January 2027.");
  expect(accepted).toEqual({ name: "Gus", version: 3 });
});
