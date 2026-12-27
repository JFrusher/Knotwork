import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

type Stored = { on?: boolean; text?: string };
const section = async (page: Page, id: string) => ((await storedDocument(page)).site?.sections as Record<string, Stored> | undefined)?.[id];

const order = (page: Page) => page.getByRole("main").getByRole("heading", { level: 3 }).allTextContents();

test.beforeEach(async ({ page }) => {
  // One nobody has touched the website of.
  await seedExampleWedding(page, undefined, { site: {} });
  await page.goto("/website");
  await expect(page.getByRole("heading", { name: "Alex & Sam" })).toBeVisible();
});

test("the site is there before anything is typed, from what is already planned", async ({ page }) => {
  expect(await order(page)).toEqual(["The day", "Getting there", "Good to know", "Gifts", "Will you be there?"]);
  await expect(page.getByRole("heading", { name: "Ceremony", level: 4 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open in maps" })).toHaveAttribute("href", /The%20Old%20Granary/);
  // Looking writes nothing.
  expect((await storedDocument(page)).site).toEqual({});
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

test("a cover photo is made smaller, kept, shown, and taken off again", async ({ page }) => {
  // Drawn in the page, so no picture has to be kept with the tests: noise, which packs worst.
  const big = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 3000;
    canvas.height = 2000;
    const draw = canvas.getContext("2d")!;
    const pixels = draw.createImageData(3000, 2000);
    for (let i = 0; i < pixels.data.length; i++) pixels.data[i] = i % 4 === 3 ? 255 : 100 + Math.random() * 40;
    draw.putImageData(pixels, 0, 0);
    const blob = await new Promise<Blob>((done) => canvas.toBlob((made) => done(made!), "image/jpeg", 0.95));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  await page.getByLabel("Cover photo file").setInputFiles({ name: "us.jpg", mimeType: "image/jpeg", buffer: Buffer.from(big) });
  const photo = page.getByRole("img", { name: "Cover photo" });
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1600, 1067]);
  await expect.poll(async () => (await storedDocument(page)).site?.photo).toMatch(/^site\.photo-[0-9a-f]{20}$/);
  await page.reload();
  await expect(photo).toBeVisible();

  await page.getByRole("button", { name: "Take the photo off" }).press("Enter");
  await expect(photo).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Cover photo" })).toBeFocused();
  await page.getByRole("button", { name: /^Undo taking off the cover photo/ }).click();
  await expect(photo).toBeVisible();

  await page.getByLabel("Cover photo file").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a picture") });
  await expect(page.getByText("That picture could not be opened. Try a JPEG or a PNG.")).toBeVisible();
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

test("the site is tried as a guest from the keyboard, with nothing of the builder on it", async ({ page }) => {
  const toggle = page.getByRole("button", { name: "Try it as a guest" });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("nothing you do here is sent or saved")).toBeVisible();
  await expect(page.getByRole("button", { name: "Back to editing" })).toBeFocused();
  await expect(page.getByRole("button", { name: /^Edit / })).toHaveCount(0);
  // Gifts has nothing in it yet, so a guest is not shown it.
  expect(await order(page)).toEqual(["The day", "Getting there"]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Edit Gifts" })).toBeVisible();
});

test("thanks name only the suppliers ticked, from the keyboard", async ({ page }) => {
  await page.getByRole("button", { name: "Who made our day" }).press("Enter");
  const boxes = page.getByRole("group", { name: "Who to thank" }).getByRole("checkbox");
  await expect(boxes.first()).not.toBeChecked();
  await expect(page.getByRole("heading", { name: "Who made our day" })).toBeVisible();
  await boxes.first().press("Space");
  await expect(boxes.first()).toBeChecked();
  await expect(page.getByRole("main").getByRole("heading", { level: 4 }).last()).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
