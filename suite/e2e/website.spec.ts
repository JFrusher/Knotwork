import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

type Stored = { on?: boolean; text?: string };
const section = async (page: Page, id: string) => ((await storedDocument(page)).site?.sections as Record<string, Stored> | undefined)?.[id];

const order = (page: Page) => page.getByRole("main").getByRole("heading", { level: 3 }).allTextContents();

test.beforeEach(async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/website");
  await expect(page.getByRole("heading", { name: "Alex & Sam" })).toBeVisible();
});

test("the site is there before anything is typed, from what is already planned", async ({ page }) => {
  expect(await order(page)).toEqual(["The day", "Getting there", "Good to know", "Gifts", "Will you be there?"]);
  await expect(page.getByRole("heading", { name: "Ceremony", level: 4 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open in maps" })).toHaveAttribute("href", /The%20Old%20Granary/);
  // Looking writes nothing.
  expect((await storedDocument(page)).site).toBeUndefined();
});

test("words are stored as they are typed, and undo takes them back", async ({ page }) => {
  await page.getByRole("button", { name: "Edit Gifts" }).click();
  await page.getByRole("textbox", { name: "Words" }).fill("Having you there is plenty.");
  await expect.poll(async () => (await section(page, "gifts"))?.text).toBe("Having you there is plenty.");
  await page.getByRole("button", { name: /^Undo the words in Gifts/ }).click();
  await expect(page.getByRole("textbox", { name: "Words" })).toHaveValue("");
  await expect.poll(async () => (await section(page, "gifts"))?.text).toBeUndefined();

  await page.getByRole("textbox", { name: "Link to your gift list" }).fill("not a link");
  await expect(page.getByText("This is not a web address yet")).toBeVisible();
  await page.getByRole("textbox", { name: "Link to your gift list" }).fill("example.com/list");
  await expect(page.getByRole("link", { name: "See our gift list" })).toHaveAttribute("href", "https://example.com/list");
  await page.getByRole("button", { name: /^Undo the words in Gifts/ }).click();
  await expect(page.getByRole("link", { name: "See our gift list" })).toHaveCount(0);
});

test("a section is added, moved and taken off from the keyboard", async ({ page }) => {
  const add = page.getByRole("button", { name: "Places to stay" });
  await add.focus();
  await page.keyboard.press("Enter");
  expect(await order(page)).toEqual(["The day", "Getting there", "Places to stay", "Good to know", "Gifts", "Will you be there?"]);

  await expect(page.getByRole("button", { name: "Close Places to stay" })).toBeFocused();

  const up = page.getByRole("button", { name: "Move up" });
  await up.focus();
  await page.keyboard.press("Enter");
  await expect(up).toBeFocused();
  await page.keyboard.press("Enter");
  expect((await order(page))[0]).toBe("Places to stay");
  await expect(up).toBeDisabled();
  await expect(page.getByRole("button", { name: "Close Places to stay" })).toBeFocused();

  await page.getByRole("button", { name: "Add an entry" }).press("Enter");
  await page.getByRole("button", { name: "Remove entry 1" }).press("Enter");
  await expect(page.getByRole("list", { name: "Places to stay: entries" })).toBeFocused();

  await page.getByRole("button", { name: "Take off" }).focus();
  await page.keyboard.press("Enter");
  expect(await order(page)).not.toContain("Places to stay");
  await expect(page.getByRole("heading", { name: "Add a section" })).toBeFocused();
  await expect.poll(async () => (await section(page, "stay"))?.on).toBe(false);
});

test("one long word does not push the site off a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Edit Gifts" }).click();
  await page.getByRole("textbox", { name: "Words" }).fill("w".repeat(120));
  const words = page.locator("p", { hasText: "w".repeat(120) });
  await expect(words).toBeVisible();
  const { x, width } = (await words.boundingBox())!;
  expect(x + width).toBeLessThanOrEqual(390);
});

for (const look of ["Classic", "Modern", "Script"]) {
  test(`${look}, with a section open and every kind of thing in it, has no accessibility violations`, async ({ page }) => {
    await page.getByRole("radio", { name: look }).check();
    await expect(page.locator("[data-look]")).toHaveAttribute("data-look", look.toLowerCase());
    await page.getByRole("button", { name: "Places to stay" }).click();
    await page.getByRole("button", { name: "Add an entry" }).click();
    await page.getByRole("textbox", { name: "Title 1" }).fill("The Example Inn");
    await page.getByRole("textbox", { name: "Website 1" }).fill("example.com");
    await expect(page.getByRole("link", { name: "The Example Inn’s website" })).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
}
