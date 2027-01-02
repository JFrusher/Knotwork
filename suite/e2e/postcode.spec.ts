import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

/* The lookup service is answered here: a test run sends nothing to it. */
test("a venue's postcode fills in its latitude and longitude, by keyboard alone", async ({ page }) => {
  await seedExampleWedding(page);
  await page.route("/api/postcode", (route) => {
    const { postcode } = route.request().postDataJSON() as { postcode: string };
    return postcode === "ZZ1 1ZZ"
      ? route.fulfill({ status: 404, json: { error: "Postcode not found." } })
      : route.fulfill({ json: { latitude: 51.501, longitude: -0.1416 } });
  });
  await page.goto("/timeline");
  await page.getByRole("tab", { name: "Day" }).press("Enter");

  const box = page.getByRole("textbox", { name: "Venue postcode" });
  await expect(box).toBeVisible();
  // The accessibility sweep sees Timeline's first tab only.
  expect((await new AxeBuilder({ page }).include('[role="tabpanel"]').analyze()).violations).toEqual([]);
  await box.fill("ZZ1 1ZZ");
  await box.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Postcode not found." })).toBeVisible();

  await box.fill("SW1A 1AA");
  await box.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("spinbutton", { name: "Latitude" })).toHaveValue("51.501");
  await expect(page.getByRole("spinbutton", { name: "Longitude" })).toHaveValue("-0.1416");
  await expect(page.getByRole("status").filter({ hasText: "filled in" })).toBeAttached();
  await expect.poll(async () => (await storedDocument(page)).timeline.day).toMatchObject({ latitude: 51.501, longitude: -0.1416 });
});
