import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/*
 * Timeline, Seating and Ceremony are drawn for a wide screen. On a phone each
 * is the same wedding as a list, to read and change, rather than a page saying
 * it needs a laptop.
 */
test.use({ viewport: { width: 390, height: 844 } });

for (const path of ["/timeline", "/seating", "/ceremony"]) {
  test(`${path} on a phone has no accessibility violations`, async ({ page }) => {
    await seedExampleWedding(page);
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("needs a wider screen")).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
  });
}

test("on a phone an opened moment and table keep their names as headings and pass axe", async ({ page }) => {
  const clean = async () => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await seedExampleWedding(page);
  await page.goto("/timeline");
  await page.getByRole("list").getByRole("button").first().press("Enter");
  await expect(page.getByLabel(/^When .* starts$/)).toBeVisible();
  await clean();
  await page.goto("/seating");
  const table = page.locator("details").first();
  await expect(table.getByRole("heading", { level: 2 })).toBeVisible();
  await table.locator("summary").press("Enter");
  await expect(table.getByRole("combobox").first()).toBeVisible();
  await clean();
});

/** Reload only once the edit is in IndexedDB: reloading mid-write lost it about one run in five. */
async function storedOnDevice(page: Page, text: string) {
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string>((resolve, reject) => {
            const open = indexedDB.open("keyval-store");
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
              const read = open.result.transaction("keyval").objectStore("keyval").get("knotwork.document");
              read.onerror = () => reject(read.error);
              read.onsuccess = () => resolve(JSON.stringify(read.result));
            };
          }),
      ),
    )
    .toContain(text);
}

test("a moment's time typed on a phone moves it, and it stays moved", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/timeline");
  const moment = page.getByRole("list").getByRole("button").first();
  await moment.press("Enter");
  const first = page.getByLabel(/^When .* starts$/);
  const name = (await first.getAttribute("aria-label"))!;
  await first.fill("10:05");
  await storedOnDevice(page, '"anchorMin":605');
  await page.reload();
  await page.getByRole("button", { name: /^10:05/ }).click();
  await expect(page.getByLabel(name)).toHaveValue("10:05");
});

test("a guest seated on a phone lands at that table", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/seating");
  const unseated = page.getByRole("region").or(page.locator("section")).filter({ hasText: "Still to seat" });
  const select = unseated.getByRole("combobox").first();
  const name = (await select.getAttribute("aria-label"))!;
  await select.selectOption({ index: 1 });
  await expect(page.getByRole("heading", { name: "Still to seat · 2" })).toBeVisible();
  // Their table is closed: open every one to find them.
  for (const table of await page.locator("details > summary").all()) await table.click();
  await expect(page.getByLabel(name)).not.toHaveValue("");
});

test("ceremony words written on a phone are kept", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/ceremony");
  const words = page.getByLabel(/^The words of /).first();
  await words.fill("Love is patient, love is kind.");
  await storedOnDevice(page, "Love is patient, love is kind.");
  await page.reload();
  await expect(page.getByLabel(/^The words of /).first()).toHaveValue("Love is patient, love is kind.");
});
