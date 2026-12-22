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
  await expect(designs.getByRole("status")).toHaveText("Saved as our style.");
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
  await designs.getByRole("button", { name: "Our style" }).click();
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
