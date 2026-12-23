import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

test("after printing, a renamed guest shows on the front page and leads back to the piece", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/stationery");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download print-ready PDF" }).click();
  await page.getByRole("button", { name: /^Download all/ }).click();
  await download;
  await expect.poll(async () => (await storedDocument(page)).stationery?.pieces?.[0]?.printed ?? null).not.toBeNull();

  await page.goto("/");
  await expect(page.getByRole("region", { name: "Next" })).toBeVisible();
  await expect(page.getByRole("link", { name: /changed since you printed/ })).toHaveCount(0);

  const document = await storedDocument(page);
  const guest = Object.values(document.guests as Record<string, { firstName: string; assignedTableId: string | null }>).find((g) => g.assignedTableId)!;
  guest.firstName = "Renamed";
  await seedExampleWedding(page, undefined, { guests: document.guests, stationery: document.stationery });
  await page.goto("/");

  const row = page.getByRole("link", { name: /1 changed since you printed/ });
  await expect(row).toBeVisible();
  expect((await new AxeBuilder({ page }).include('section[aria-labelledby="waiting-heading"]').analyze()).violations).toEqual([]);
  await row.press("Enter");
  await expect(page).toHaveURL(/\/stationery\?piece=/);
});
