import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/* What a couple sees when they open a venue's link. */
const TOKEN = "0123456789abcdef0123456789abcdef";

const table = (id: string, label: string, x: number) => ({ id, label, x, y: 200, type: "round", capacity: 8, rotation: 0, seatMode: "table", assignedGuestIds: [] });
const PAGE = {
  name: "The Old Granary",
  maxGuests: 110,
  stock: [{ type: "round", size: "1.5 m", seats: 8, quantity: 12 }],
  layouts: [
    { name: "Dinner", room: { tables: { a: table("a", "Table 1", 200), b: table("b", "Table 2", 500) } } },
    { name: "Cabaret", room: { tables: { c: table("c", "Table 1", 300) } } },
  ],
};

test("a venue's link shows its tables and each suggested layout", async ({ page }) => {
  await page.route(`**/api/venues/${TOKEN}`, (route) => route.fulfill({ json: { page: PAGE } }));
  await page.goto(`/venue/${TOKEN}`);

  await expect(page.getByRole("heading", { level: 1, name: "The Old Granary" })).toBeVisible();
  await expect(page.getByText("Seats up to 110 guests.")).toBeVisible();
  await expect(page.getByText("Round, 1.5 m, seats 8")).toBeVisible();
  await expect(page.getByText("12 available")).toBeVisible();
  await expect(page.getByText("2 tables, 16 seats.")).toBeVisible();

  await page.getByRole("button", { name: "Cabaret" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("1 table, 8 seats.")).toBeVisible();

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a link that was taken down says so", async ({ page }) => {
  await page.route("**/api/venues/*", (route) => route.fulfill({ status: 404, json: { error: "This link is not live." } }));
  await page.goto(`/venue/${TOKEN}`);
  await expect(page.getByText("This link is not live. Ask the venue for a new one.")).toBeVisible();
});
