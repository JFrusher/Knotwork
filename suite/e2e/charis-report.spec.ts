import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

test("an answer that misses can be reported from the keyboard, and Escape keeps Charis open", async ({ page }) => {
  await page.route("**/api/assistant", (route) => route.fulfill({ contentType: "application/x-ndjson", body: `${JSON.stringify({ text: "I can't do that yet." })}\n` }));
  let sent: unknown;
  await page.route("**/api/feedback", (route) => ((sent = route.request().postDataJSON()), route.fulfill({ status: 204 })));
  await seedExampleWedding(page);
  await page.goto("/");
  await page.getByRole("button", { name: /^Ask Charis/ }).click();
  const charis = page.getByRole("region", { name: /^Charis, your wedding/ });
  await page.keyboard.type("Book the florist");
  await page.keyboard.press("Enter");

  const report = charis.getByRole("button", { name: "Not what you wanted? Tell us" });
  const dialog = page.getByRole("dialog", { name: "What should Charis have done?" });
  await report.press("Enter");
  await expect(dialog.getByRole("radio", { name: "Charis" })).toBeChecked();
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(charis).toBeVisible();

  await report.press("Enter");
  await dialog.getByRole("radio", { name: /^2 of 5/ }).check({ force: true });
  await dialog.getByRole("textbox").fill("She should be able to book it.");
  await dialog.getByRole("button", { name: "Send" }).click();
  // The box renames itself once sent.
  await expect(page.getByRole("dialog", { name: "Thank you" })).toBeVisible();
  expect(sent).toMatchObject({ rating: 2, topic: "charis", message: "She should be able to book it." });
});
