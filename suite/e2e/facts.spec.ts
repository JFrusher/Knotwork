import { expect, test } from "@playwright/test";
import { openSeating, seedExampleWedding } from "./wedding";

/**
 * The wedding's names, venue and date are edited in one place — the Data
 * panel. Timeline and Seating each had their own fields for them, and each
 * wrote its copy back over the others.
 */
test("Timeline shows the wedding's facts and sends you to Data to change them", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/timeline");
  await page.getByRole("tab", { name: "Day" }).click();
  // The tool's own panel; the header carries the names too, as a menu.
  const tool = page.getByRole("main");

  await expect(tool.getByText("Alex & Sam", { exact: true })).toBeVisible();
  await expect(page.getByText("The Old Granary · 1 June 2028")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Couple", exact: true })).toHaveCount(0);

  await page.getByRole("link", { name: "Change names, date or venue" }).click();
  await page.getByLabel("One of you").fill("Robin");
  await page.getByLabel("The other").fill("Kit");
  await page.goBack();
  await page.getByRole("tab", { name: "Day" }).click();

  await expect(tool.getByText("Robin & Kit", { exact: true })).toBeVisible();
});

test("Seating shows the wedding's names without offering to rename it", async ({ page }) => {
  await seedExampleWedding(page);
  await openSeating(page);

  const tool = page.getByRole("main");
  await expect(tool.getByText("Alex & Sam", { exact: true })).toBeVisible();
  await expect(tool.getByRole("button", { name: "Alex & Sam" })).toHaveCount(0);
});

/**
 * Sides and group shots are named after the partners — the example wedding is
 * Alex and Sam, and "Bride's" and "Groom's" fitted neither of them.
 */
test("sides and group shots are named after the partners", async ({ page }) => {
  await seedExampleWedding(page);
  await openSeating(page);
  await expect(page.getByRole("button", { name: "Alex’s", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sam’s", exact: true })).toBeVisible();
  await expect(page.getByText(/Bride|Groom/)).toHaveCount(0);

  // Renamed in one place, renamed everywhere.
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Settings" }).getByRole("link", { name: "Wedding" }).click();
  await page.getByLabel("The other").fill("Samira");
  await page.getByRole("navigation", { name: "Tools" }).getByRole("link", { name: "Seating" }).click();
  await expect(page.getByRole("button", { name: "Samira’s", exact: true })).toBeVisible();

  await page.goto("/group-shots");
  await page.getByRole("button", { name: "Seed the classic list" }).click();
  // Section names are editable, so they are the value of a field.
  await expect
    .poll(() => page.locator("input").evaluateAll((fields) => fields.map((f) => (f as HTMLInputElement).value)))
    .toContain("Alex’s family");
  await expect(page.getByText("Samira with their parents")).toBeVisible();
  await expect(page.getByText(/bride|groom/i)).toHaveCount(0);
});

test("\"Add the venue\" lands in the venue box", async ({ page }) => {
  await page.goto("/settings?tab=wedding#venue");
  await expect(page.getByLabel("Venue")).toBeFocused();
});
