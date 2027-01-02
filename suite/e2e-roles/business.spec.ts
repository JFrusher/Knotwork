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
