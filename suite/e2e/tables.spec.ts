import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

type Item = { name: string; x: number; y: number; width: number };
const setups = async (page: Parameters<typeof storedDocument>[0]) =>
  ((await storedDocument(page)).tableSetups?.setups ?? []) as Array<{ place: Item[]; tableIds: string[] }>;
const plate = async (page: Parameters<typeof storedDocument>[0]) => (await setups(page))[0]!.place.find((item) => item.name === "Plate")!;

/*
 * A place is designed once. Moving its plate from any chair moves it at all of
 * them, and the list of what is needed counts every chair of the tables chosen.
 */
test("a place designed once is laid at every chair, by keyboard and by dragging", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/tables");
  await page.getByRole("button", { name: "Simple" }).click();

  const table = page.getByRole("group", { name: "Simple: the whole table" });
  await table.getByRole("button", { name: "Plate" }).focus();
  // The one the keyboard reaches is at the top chair, which faces down: up on screen is towards that diner.
  const before = (await table.getByRole("button", { name: "Plate" }).boundingBox())!.y;
  await page.keyboard.press("ArrowUp");
  await expect.poll(async () => (await plate(page)).y).toBe(13.5);
  expect((await table.getByRole("button", { name: "Plate" }).boundingBox())!.y).toBeLessThan(before);

  // A size half typed is kept when something else is picked.
  await page.getByRole("spinbutton", { name: "Width (cm)" }).fill("27");
  await table.getByRole("button", { name: "Flowers" }).click();
  await expect.poll(async () => (await plate(page)).width).toBe(27);

  const box = (await table.getByRole("button", { name: "Flowers" }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => ((await setups(page))[0] as unknown as { middle: Item[] }).middle[0]!.x).toBeGreaterThan(5);

  await page.getByRole("checkbox").first().check();
  await expect.poll(async () => (await setups(page))[0]!.tableIds.length).toBe(1);
  await expect(page.getByRole("heading", { name: "You need, for 1 table" })).toBeVisible();

  await page.getByRole("button", { name: "One place" }).click();
  await expect(page.getByRole("group", { name: "Simple: one place" })).toBeVisible();
});

test("the venue's document, the list and a picture each download", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/tables");
  await page.getByRole("button", { name: "Simple" }).click();
  await page.getByRole("button", { name: "List of what’s needed" }).click();
  await expect(page.getByText("Choose which tables are laid this way first")).toBeVisible();
  await page.getByRole("button", { name: "Lay every table this way" }).click();
  for (const [button, file] of [["Everything for the venue", /-tables-for-the-venue\.pdf$/], ["List of what’s needed", /-tables\.csv$/], ["Picture of this", /-simple\.png$/]] as const) {
    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: button }).click();
    expect((await saved).suggestedFilename()).toMatch(file);
  }
});

test("a phone is not shown the tool before its switch is on", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page);
  await page.goto("/stationery");
  await expect(page.getByRole("link", { name: "Boxes" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tables" })).toHaveCount(0);
});
