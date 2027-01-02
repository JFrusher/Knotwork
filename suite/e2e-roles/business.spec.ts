import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./people";

test("a venue sees its screens on the business side", async ({ person }) => {
  const venue = await person("venue");
  await venue.call("PUT", "/api/venues", { name: "The Old Granary", maxGuests: 110, stock: [], layouts: [] });
  const page = await venue.context.newPage();
  await page.goto("/business");
  await expect(page.getByRole("link", { name: "Your venue" })).toBeVisible();
});

test("one of a couple does not see the business side", async ({ couple }) => {
  const someone = await couple();
  const response = await someone.context.request.get("/business");
  expect(response.status()).toBe(404);
});

test("a venue edits its page on the business side, and its bookings say where they come from", async ({ person }) => {
  const venue = await person("venue");
  await venue.call("PUT", "/api/venues", { name: "The Old Granary", maxGuests: 110, stock: [], layouts: [] });
  const page = await venue.context.newPage();
  await page.goto("/business/venue");
  await expect(page.getByText("A couple who connects from your venue page appears here.")).toBeVisible();
  await page.getByRole("link", { name: "Your venue page" }).click();
  await expect(page.getByLabel("Venue name")).toHaveValue("The Old Granary");
  await expect(page.getByRole("link", { name: "draw your room in Seating" })).toHaveCount(0);
});

test("a venue draws a layout on the business side with no guest controls, and publishes it", async ({ person }) => {
  const venue = await person("venue");
  await venue.call("PUT", "/api/venues", { name: "The Old Granary", maxGuests: 110, stock: [], layouts: [] });
  const page = await venue.context.newPage();
  await page.goto("/business/venue/page");
  await page.getByRole("button", { name: "Draw a new layout" }).click();
  await page.getByRole("button", { name: /^Round/ }).first().press("Enter");
  await expect(page.getByRole("button", { name: "Table 1, 8 seats" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Guests" })).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  await expect(page.getByRole("button", { name: /Seating rules|Warnings|Snapshots|Seat with Charis/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Back to your page" }).click();
  await page.getByRole("button", { name: "Update the page" }).click();
  await expect(page.getByText("Published.")).toBeVisible();
  const { page: kept } = await venue.call("GET", "/api/venues");
  expect(Object.keys(kept.content.layouts[0].room.tables)).toHaveLength(1);
});
