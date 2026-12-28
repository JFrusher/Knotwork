import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

const style = async (page: Page) => (await storedDocument(page)).style;

test("a couple make their style by keyboard, put their website in it, and it follows each change", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/website");
  await expect(page.getByRole("radio", { name: "Our style" })).toHaveCount(0);
  await page.getByRole("link", { name: "Make a style of your own" }).click();

  const designs = page.getByRole("dialog", { name: "Designs" });
  await expect(designs.getByRole("img", { name: "Invitation in sage, clean lettering, Modern layout" })).toBeVisible();
  for (const part of ["Navy and silver", "Bold", "Script"]) await designs.getByRole("button", { name: part }).press("Enter");
  await designs.getByRole("button", { name: "Welcome banner" }).press("Enter");
  await expect(designs.getByRole("img", { name: "Welcome banner in navy and silver, bold lettering, Script layout" })).toBeVisible();
  // Trying things on saves nothing.
  expect(await style(page)).toBeUndefined();
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);

  await designs.getByRole("button", { name: "Use as our style" }).press("Enter");
  await expect(designs.getByRole("status").filter({ hasText: "Saved as our style." })).toBeVisible();
  await expect(designs.getByRole("button", { name: "This is our style" })).toBeFocused();
  await expect.poll(() => style(page)).toEqual({ colours: "navy", lettering: "bold", layout: "script" });

  await designs.getByRole("link", { name: "Go to your website" }).click();
  const site = page.locator("[data-look]");
  await expect(site).toHaveAttribute("data-look", "modern");
  await page.getByRole("radio", { name: "Our style" }).check();
  await expect(site).toHaveAttribute("data-look", "script");
  await expect(site).toHaveAttribute("data-lettering", "bold");
  await expect(site.getByRole("heading", { name: "Alex & Sam" })).toHaveCSS("color", "rgb(27, 37, 54)");
  expect((await new AxeBuilder({ page }).include("[data-look]").analyze()).violations).toEqual([]);

  // Their own colours, one of them too pale to read.
  await page.getByRole("link", { name: "Change our style" }).click();
  await designs.getByRole("button", { name: "Our own" }).click();
  await designs.getByLabel("Main colour").fill("#f7d7da");
  await expect(designs.getByText("a little darker where it is used for words")).toBeVisible();
  await designs.getByRole("button", { name: "Use as our style" }).click();
  await designs.getByRole("link", { name: "Go to your website" }).click();
  await expect(site).toHaveAttribute("data-lettering", "bold");
  await expect(site.getByRole("heading", { name: "Alex & Sam" })).not.toHaveCSS("color", "rgb(27, 37, 54)");
  expect((await new AxeBuilder({ page }).include("[data-look]").analyze()).violations).toEqual([]);
});

test("undo in the window takes the style back", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/stationery?designs=style");
  const designs = page.getByRole("dialog", { name: "Designs" });
  await designs.getByRole("button", { name: "Blush" }).click();
  await designs.getByRole("button", { name: "Use as our style" }).click();
  await expect.poll(async () => (await style(page))?.colours).toBe("blush");
  // What is picked but not saved outlives a look at the card designs, and the undo.
  await designs.getByRole("button", { name: "Elegant" }).click();
  await designs.getByRole("button", { name: "Card designs" }).click();
  await designs.getByRole("button", { name: "Our style", exact: true }).click();
  await designs.getByRole("button", { name: "Undo" }).click();
  await expect(designs.getByRole("button", { name: "Elegant" })).toHaveAttribute("aria-pressed", "true");
  await expect(designs.getByRole("button", { name: "Sage" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => style(page)).toBeUndefined();
});

test("on a phone the website says where a style is made, instead of a link that opens nothing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page);
  await page.goto("/website");
  await expect(page.getByText("Make a style of your own on a laptop or tablet.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Make a style of your own" })).toHaveCount(0);
});

test("cards wear the style by keyboard, follow each change, say when a print is out of date, and go back as they were", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/stationery");
  const pieces = page.getByRole("navigation", { name: "Pieces" });
  const look = pieces.getByRole("group", { name: "The look of Place cards" });
  const paper = async () => {
    const stationery = (await storedDocument(page)).stationery as { pieces: Array<{ template: unknown }> };
    return stationery.pieces[0]!.template;
  };
  // Nothing to wear until a style is saved.
  await expect(look).toHaveCount(0);

  const designs = page.getByRole("dialog", { name: "Designs" });
  const wear = async (part: string) => {
    await pieces.getByRole("button", { name: "Designs" }).click();
    await designs.getByRole("button", { name: "Our style", exact: true }).click();
    await designs.getByRole("button", { name: part }).click();
    await designs.getByRole("button", { name: "Use as our style" }).click();
  };
  await wear("Burgundy");
  await expect(designs.getByText("0 of your 1 cards are in our style.")).toBeVisible();
  await designs.getByRole("button", { name: "Put all your cards in our style" }).press("Enter");
  await expect(designs.getByText("All your cards are in our style, and change with it.")).toBeVisible();
  await page.keyboard.press("Escape");

  // Their style is one more design to start from, beside the looks it could be, and by keyboard.
  await pieces.getByRole("button", { name: "Designs" }).click();
  await designs.getByRole("button", { name: "Card designs" }).click();
  await expect(designs.getByRole("button", { name: /^Save the date Our style, A6 card/ })).toBeVisible();
  // The place cards they have are in it: that tile says so, and the look they left does not.
  await expect(designs.getByRole("button", { name: /^Place card Our style.*In your stationery$/ })).toBeVisible();
  await expect(designs.getByRole("button", { name: /^Place card Classic.*In your stationery$/ })).toHaveCount(0);
  await designs.getByRole("button", { name: /^Save the date Our style/ }).press("Enter");
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);
  await designs.getByRole("button", { name: "Add to your stationery" }).press("Enter");
  await expect(pieces.getByRole("group", { name: "The look of Save the date" }).getByRole("button", { name: "Our style" })).toHaveAttribute("aria-pressed", "true");
  await pieces.getByRole("button", { name: "Place cards", exact: true }).click();

  const name = page.getByRole("region", { name: "Card" }).getByText("Alex Morgan", { exact: true }).first();
  const inkOf = () => name.evaluate((el) => getComputedStyle(el).color + getComputedStyle(el).fontFamily + (el.getAttribute("fill") ?? ""));
  await expect(look.getByRole("button", { name: "Our style" })).toHaveAttribute("aria-pressed", "true");
  const burgundy = await inkOf();
  expect((await new AxeBuilder({ page }).include("nav[aria-label=Pieces]").analyze()).violations).toEqual([]);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download print-ready PDF" }).click();
  await page.getByRole("button", { name: /^Download all \d+ sheets$/ }).click();
  await download;
  await expect(page.getByText("The style has changed since this was printed")).toHaveCount(0);
  await wear("Bold");
  await page.keyboard.press("Escape");
  await expect(page.getByText("The style has changed since this was printed")).toBeVisible();
  await expect.poll(inkOf).not.toBe(burgundy);

  // Back to its own look, exactly, and into the style again.
  await look.getByRole("button", { name: "Current look" }).press("Enter");
  await expect(look.getByRole("button", { name: "Current look" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => JSON.stringify(await paper())).not.toContain('"roles"');
  await look.getByRole("button", { name: "Our style" }).press("Enter");
  await expect(look.getByRole("button", { name: "Our style" })).toHaveAttribute("aria-pressed", "true");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});

test("from the front page to a sheet for suppliers, by keyboard", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/");
  await page.getByText("Set up and share").press("Enter");
  await expect(page.getByRole("link", { name: "Make our style" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("link", { name: "Make our style" }).press("Enter");

  const designs = page.getByRole("dialog", { name: "Designs" });
  const sheet = designs.getByRole("button", { name: "Download a sheet for suppliers (PDF)" });
  // Nothing to send until a style is saved.
  await expect(designs.getByRole("button", { name: "Use as our style" })).toBeVisible();
  await expect(sheet).toHaveCount(0);
  await designs.getByRole("button", { name: "Use as our style" }).press("Enter");

  const downloading = page.waitForEvent("download");
  await sheet.press("Enter");
  expect((await downloading).suggestedFilename()).toBe("our-style.pdf");
  await expect(designs.getByRole("status").filter({ hasText: "Sheet downloaded." })).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);

  await page.goto("/");
  await page.getByText("Set up and share").press("Enter");
  await expect(page.getByRole("link", { name: "Change our style" })).toBeVisible();
});

test("a ready-made style sets all three parts, and any one can then be changed", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/stationery?designs=style");
  const designs = page.getByRole("dialog", { name: "Designs" });
  await designs.getByRole("button", { name: "Barn" }).press("Enter");
  await expect(designs.getByRole("img", { name: "Invitation in terracotta, storybook lettering, Banded layout" })).toBeVisible();
  await designs.getByRole("button", { name: "Corners" }).press("Enter");
  await expect(designs.getByRole("button", { name: "Barn" })).toHaveAttribute("aria-pressed", "false");
  expect((await new AxeBuilder({ page }).include("dialog").analyze()).violations).toEqual([]);
  await designs.getByRole("button", { name: "Use as our style" }).press("Enter");
  await expect.poll(() => style(page)).toEqual({ colours: "terracotta", lettering: "storybook", layout: "corners" });
  await page.goto("/website");
  await page.getByRole("radio", { name: "Banded" }).check();
  expect((await new AxeBuilder({ page }).include("[data-look]").analyze()).violations).toEqual([]);
  await page.getByRole("radio", { name: "Corners" }).check();
  expect((await new AxeBuilder({ page }).include("[data-look]").analyze()).violations).toEqual([]);
});
