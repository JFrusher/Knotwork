import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/* After the day: a gift written down and a thank-you ticked stay, and the template download has nobody in it. */

test("a gift and a thank-you are kept", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  await page.getByText("Thank-yous").click();
  const gift = page.getByLabel(/^What .* gave$/).first();
  const name = (await gift.getAttribute("aria-label"))!;
  await gift.fill("A teapot");
  await page.getByRole("checkbox", { name: "Thanked" }).first().check();
  await expect(page.getByText(/· 1 of \d+ thanked/)).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include("details").analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.reload();
  await page.getByText("Thank-yous").click();
  await expect(page.getByLabel(name)).toHaveValue("A teapot");
  await expect(page.getByText(/· 1 of \d+ thanked/)).toBeVisible();
});

test("an address is beside the name to write the note by, with a way to the labels", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  await page.getByRole("button", { name: /name, email and address$/ }).first().press("Enter");
  await page.getByRole("dialog").getByLabel("Postal address").fill("14 Mill Lane\nLudlow");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).press("Enter");
  await page.getByText("Thank-yous").press("Enter");
  await expect(page.getByText("14 Mill Lane, Ludlow").first()).toBeVisible();
  await page.getByRole("link", { name: "Print address labels in Stationery" }).press("Enter");
  await expect(page).toHaveURL(/\/stationery$/);
});

test("the template has no guests in it", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/settings?tab=account");
  const waiting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export as a template" }).click();
  const file = await (await waiting).createReadStream();
  let text = "";
  for await (const chunk of file) text += chunk;
  const doc = JSON.parse(text) as { guests: object; timeline: { blocks: unknown[] } };
  expect(Object.keys(doc.guests)).toEqual([]);
  expect(doc.timeline.blocks.length).toBeGreaterThan(0);
});
