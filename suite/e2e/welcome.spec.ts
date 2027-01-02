import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { storedDocument } from "./wedding";

/*
 * Someone arriving with nothing: what Knotwork is, a look around a finished
 * wedding, and the way back out to their own.
 */
test("a first visit can explore the example, then start its own wedding", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "A seating plan you can see, not an Excel sheet.", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Set up your wedding" })).toBeVisible();

  await page.getByRole("button", { name: "Explore the example wedding" }).click();
  await expect(page.getByRole("dialog", { name: /Your wedding/ })).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(page.getByRole("heading", { name: "Alex & Sam", level: 1 })).toBeVisible();
  const banner = page.getByRole("region", { name: "Example wedding" });
  await expect(banner).toBeVisible();

  await banner.getByRole("button", { name: "Start your own wedding" }).click();
  await expect(page.getByRole("heading", { name: "A seating plan you can see, not an Excel sheet.", level: 1 })).toBeVisible();
  await expect.poll(async () => (await storedDocument(page)).exampleWedding).toBeUndefined();

  // Changed their mind: one undo, from any tool, brings the example back.
  await page.getByRole("navigation", { name: "Tools" }).getByRole("link", { name: "Seating" }).click();
  await page.getByRole("button", { name: "Undo starting your own wedding" }).click();
  await expect.poll(async () => (await storedDocument(page)).exampleWedding).toBe(true);
});

test("someone who went past the front page can still open the example, until there is a wedding", async ({ page }) => {
  await page.goto("/guests");
  const offer = page.getByRole("button", { name: "Explore the example wedding" });
  await offer.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: /Your wedding/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Example wedding" })).toBeVisible();

  await page.getByRole("navigation", { name: "Tools" }).getByRole("link", { name: "Seating" }).click();
  await expect(page).toHaveURL(/\/seating$/);
  await expect(offer).toHaveCount(0);
});

test("the welcome stays welcoming after a reload, and a setup replaces it", async ({ page }) => {
  await page.goto("/");
  await page.reload();
  await page.getByRole("link", { name: "Set up your wedding" }).click();
  await expect(page).toHaveURL(/\/setup$/);
});

test("the front page's three ways in wrap, neither pushing the page sideways nor squeezing the picture", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Set up your wedding" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(640);

  await page.setViewportSize({ width: 1440, height: 900 });
  const picture = await page.getByRole("img", { name: /The seating plan of the example wedding/ }).boundingBox();
  expect(picture!.width).toBeGreaterThan(400);
});

test("a planner says so on the front page and reaches their way in from the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "I’m a wedding planner" }).press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "The whole wedding, drawn on one plan." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start your first client" }).first()).toHaveAttribute("href", "/login?next=%2Fweddings");
});

test("someone who is not a planner can say so, and change their mind", async ({ page }) => {
  await page.goto("/");
  const door = page.getByRole("link", { name: "I’m a wedding planner" });
  await page.getByRole("button", { name: "I’m not" }).press("Enter");
  await expect(page.getByText("Plan weddings for other people?")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Planning for other people after all?")).toBeVisible();
  // Disabled, at half opacity, until the stored wedding has loaded: axe must not catch it turning on.
  for (const name of ["Try the seating plan", "Explore the example wedding"]) await expect(page.getByRole("button", { name })).toHaveCSS("opacity", "1");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await door.press("Enter");
  await expect(page).toHaveURL(/\/planners$/);
  await page.goto("/");
  await expect(page.getByText("Plan weddings for other people?")).toBeVisible();
});

test("an invite greets the couple by name before they sign in", async ({ page }) => {
  await page.goto("/invite/not-a-real-token#names=Priya+%26+Tom&date=2027-02-14&from=Rowan+Lane+Weddings");
  await expect(page.getByRole("heading", { level: 1, name: "Priya & Tom" })).toBeVisible();
  await expect(page.getByText("Rowan Lane Weddings invited you")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
