import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

/* What a couple sees when they open a venue's link. */
const TOKEN = "0123456789abcdef0123456789abcdef";

const table = (id: string, label: string, x: number) => ({ id, label, x, y: 200, type: "round", capacity: 8, rotation: 0, seatMode: "table", assignedGuestIds: [] });
const PAGE = {
  name: "The Old Granary",
  maxGuests: 110,
  email: "events@granary.example",
  phone: "01000 000000",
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
  await expect(page.getByRole("link", { name: "events@granary.example" })).toHaveAttribute("href", "mailto:events@granary.example");
  await expect(page.getByRole("link", { name: "01000 000000" })).toHaveAttribute("href", "tel:01000000000");
  await expect(page.getByText("Round, 1.5 m, seats 8")).toBeVisible();
  await expect(page.getByText("12 available")).toBeVisible();
  await expect(page.getByText("2 tables, 16 seats.")).toBeVisible();

  await page.getByRole("button", { name: "Cabaret" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("1 table, 8 seats.")).toBeVisible();

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a link that was hidden or taken down says so", async ({ page }) => {
  await page.route("**/api/venues/*", (route) => route.fulfill({ status: 404, json: { error: "This link is not live." } }));
  await page.goto(`/venue/${TOKEN}`);
  await expect(page.getByText("This page is not showing just now. Check with the venue.")).toBeVisible();
});

test("a couple takes a venue's layout, and Seating warns past its stock", async ({ page }) => {
  await seedExampleWedding(page);
  const small = { ...PAGE, stock: [{ type: "round", size: "1.5 m", seats: 8, quantity: 1 }] };
  await page.route(`**/api/venues/${TOKEN}`, (route) => route.fulfill({ json: { page: small } }));
  await page.goto(`/venue/${TOKEN}`);
  await page.getByRole("link", { name: "Use this layout in my wedding" }).click();

  await expect(page.getByText(/You have \d+ coming\. The Old Granary seats 110\./)).toBeVisible();
  await expect(page.getByText(/This replaces your current tables, and 97 seated guests become unseated\./)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Use this layout" }).click();

  const seating = async () => (await storedDocument(page))["seating"] as { tables: object; venueStock?: unknown };
  await expect.poll(async () => Object.keys((await seating()).tables)).toEqual(["a", "b"]);
  expect((await seating()).venueStock).toEqual({ venue: "The Old Granary", stock: small.stock, maxGuests: 110 });

  await page.getByRole("link", { name: "Open Seating" }).click();
  await page.getByRole("button", { name: /warning/i }).first().click();
  await expect(page.getByText("Round tables: your plan has 2, The Old Granary has 1.")).toBeVisible();
  // Seating has written the plan by now and the venue's numbers are still in it.
  await page.getByRole("button", { name: "Stop checking" }).click();
  await expect.poll(async () => (await seating()).venueStock).toBeUndefined();
});

test("a couple checks their own plan against the tables, and keeps it", async ({ page }) => {
  await seedExampleWedding(page);
  await page.route(`**/api/venues/${TOKEN}`, (route) => route.fulfill({ json: { page: PAGE } }));
  await page.goto(`/venue/${TOKEN}`);
  const before = Object.keys(((await storedDocument(page))["seating"] as { tables: object }).tables);
  await page.getByRole("link", { name: "Check my plan against these tables" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Check my plan against these tables" }).click();

  const seating = async () => (await storedDocument(page))["seating"] as { tables: object; venueStock?: unknown };
  await expect.poll(async () => (await seating()).venueStock).toEqual({ venue: "The Old Granary", stock: PAGE.stock, maxGuests: 110 });
  expect(Object.keys((await seating()).tables)).toEqual(before);
});

test("an address for a layout the venue has removed changes nothing", async ({ page }) => {
  await page.route(`**/api/venues/${TOKEN}`, (route) => route.fulfill({ json: { page: PAGE } }));
  await page.goto(`/venue/${TOKEN}/use?layout=9`);
  await expect(page.getByText("That layout is no longer there.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Use this layout|Check my plan/ })).toHaveCount(0);
});

test("on a venue's own screen Charis talks to the venue, and sends the venue page rather than a wedding", async ({ page }) => {
  const sent: string[] = [];
  await page.route("**/api/venues", (route) => route.fulfill({ json: { page: { content: PAGE } } }));
  await page.route("**/api/assistant/sheet", (route) => {
    sent.push(route.request().postData()!);
    return route.fulfill({ contentType: "application/x-ndjson", body: `${JSON.stringify({ text: "Your page has two layouts. [[show:tables]]" })}\n` });
  });
  await page.goto("/your-venue");
  await page.getByRole("button", { name: /Ask Charis/ }).click();

  const charis = page.getByRole("region", { name: "Charis, your wedding assistant" });
  await expect(charis).toContainText("How can I help with your venue?");
  await expect(charis.getByRole("button", { name: "Point at something to ask about it" })).toHaveCount(0);
  await charis.getByRole("button", { name: "Check my page for anything missing" }).press("Enter");
  await expect(charis).toContainText("Your page has two layouts.");

  const body = JSON.parse(sent[0]!) as Record<string, unknown>;
  expect(body.who).toBe("venue");
  expect(body.wedding).toBeUndefined();
  expect(body.facts).toContain("The Old Granary");
});

test("a venue prints a show-round card with its name and code", async ({ page }) => {
  await page.route(`**/api/venues/${TOKEN}`, (route) => route.fulfill({ json: { page: PAGE } }));
  await page.goto(`/venue/${TOKEN}/card`);
  await expect(page.getByRole("heading", { level: 1, name: "The Old Granary" })).toBeVisible();
  await expect(page.getByRole("img", { name: "QR code for this venue's page" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print the card" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("button", { name: "Print the card" })).toBeHidden();
  // One A6 sheet, no second page of chrome.
  const sheets = (await page.pdf({ preferCSSPageSize: true })).toString("latin1").match(/\/Type\s*\/Page\b/g);
  expect(sheets).toHaveLength(1);
});

test("a couple with no account is offered one from the venue's Connect button", async ({ page }) => {
  await page.route(`**/api/venues/${TOKEN}`, (route) => route.fulfill({ json: { page: PAGE } }));
  await page.goto(`/venue/${TOKEN}`);
  await page.getByRole("link", { name: "Connect with The Old Granary" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "go on without signing up" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

const SETUP = { name: "Guest tables", place: [{ kind: "plate", name: "Dinner plate", x: 0, y: 14.5, width: 25, height: 25, turn: 0, colour: "", brings: "venue" }], middle: [] };

test("a couple sees how the venue lays its tables, and can ask for a copy by keyboard", async ({ page }) => {
  await page.route(`**/api/venues/${TOKEN}`, (route) => route.fulfill({ json: { page: { ...PAGE, setups: [SETUP] } } }));
  await page.goto(`/venue/${TOKEN}`);
  await expect(page.getByRole("img", { name: "Guest tables: the whole table" })).toBeVisible();
  await expect(page.getByText("We bring: Dinner plate.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("link", { name: "Use “Guest tables” in my wedding" }).focus();
  await page.keyboard.press("Enter");
  // No Tables switch here, and no account: it says so and changes nothing.
  await expect(page.getByRole("button", { name: "Use this setup" })).toBeDisabled();
  await expect(page.getByText("Table setups are not open to your account yet.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
