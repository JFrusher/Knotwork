import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

/*
 * Which tools a wedding shows is the wedding's own choice, kept in it: the
 * five by default, any of them removable, and a removal only ever hides.
 */

test("a new wedding has Guests and the five in the header, and adds the rest from Tools", async ({ page }) => {
  await page.goto("/");
  const tabs = page.getByRole("navigation", { name: "Tools" });
  // The last is the icon-only link to Settings, "Add or remove tools".
  await expect(tabs.getByRole("link")).toHaveText(["Guests", "Seating", "Stationery", "Timeline", "Delegation", "Group shots", ""]);

  await tabs.getByRole("button", { name: "All tools" }).click();
  await tabs.getByRole("link", { name: "Add or remove tools" }).last().click();
  const panel = page.getByRole("main");
  // Guests is not in the toolbox: every tool is built on it, so it cannot go.
  await expect(panel.getByRole("button", { name: /Guests/ })).toHaveCount(0);
  await panel.getByRole("button", { name: "Add Money" }).click();

  await expect(tabs.getByRole("link", { name: "Money" })).toBeVisible();
  await tabs.getByRole("link", { name: "Money" }).click();
  await expect(page).toHaveURL(/\/money$/);
});

test("Website is added from Tools and opened from the front page, all by keyboard", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/settings?tab=tools");
  const panel = page.getByRole("main");
  await panel.getByRole("button", { name: "Remove Website" }).press("Enter");
  await panel.getByRole("button", { name: "Add Website" }).press("Enter");
  // Leaving before it is stored would open the wedding from before.
  await expect.poll(async () => (await storedDocument(page)).tools?.shown).toContain("website");
  await expect(panel.getByRole("button", { name: "Remove Website" })).toBeVisible();
  await page.goto("/");
  await page.getByRole("region", { name: "Where things stand" }).getByRole("link", { name: /Website/ }).press("Enter");
  await expect(page).toHaveURL(/\/website$/);
  await expect(page.getByText("Having you there is plenty.").first()).toBeVisible();
});

test("a tool removed from Tools leaves the header, and undo brings it back", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/checklist");
  const tabs = page.getByRole("navigation", { name: "Tools" });
  await expect(tabs.getByRole("link", { name: "Seating" })).toBeVisible();

  await tabs.getByRole("button", { name: "All tools" }).click();
  await tabs.getByRole("link", { name: "Add or remove tools" }).last().click();
  const panel = page.getByRole("main");
  await panel.getByRole("button", { name: "Remove Seating" }).click();
  await expect(panel.getByRole("button", { name: "Add Seating" })).toBeVisible();

  await expect(tabs.getByRole("link", { name: "Seating" })).toHaveCount(0);
  await expect(tabs.getByRole("link", { name: "Timeline" })).toBeVisible();

  await page.getByRole("button", { name: "Undo removing Seating" }).click();
  await expect(tabs.getByRole("link", { name: "Seating" })).toBeVisible();
});

test("a removal is kept in the wedding and survives a reload", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/settings?tab=tools");
  const panel = page.getByRole("main");
  await panel.getByRole("button", { name: "Remove Group shots" }).click();

  // Stored before the reload is relied on: the write is what is being tested.
  await expect
    .poll(async () => (await storedDocument(page)).tools?.shown)
    .toEqual(["seating", "place-cards", "timeline", "delegation", "website", "ceremony", "boxes", "bar", "money", "checklist", "binder"]);
  await page.goto("/");

  const tabs = page.getByRole("navigation", { name: "Tools" });
  await expect(tabs.getByRole("link", { name: "Delegation" })).toBeVisible();
  await expect(tabs.getByRole("link", { name: "Group shots" })).toHaveCount(0);
  // Its area on the front page goes with it; the wedding's own pages stay.
  const areas = page.getByRole("region", { name: "Where things stand" });
  await expect(areas.getByRole("link", { name: /Guests/ })).toBeVisible();
  await expect(areas.getByRole("link", { name: /Group shots/ })).toHaveCount(0);
});
