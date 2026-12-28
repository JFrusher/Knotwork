import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

const ID = "44444444-4444-4444-8444-444444444444";

/*
 * The library lives on the account, so its routes are answered here. What is
 * worth holding: nobody from this wedding goes into it, and putting a design
 * into a wedding is one change, taken back by one undo.
 */
test("a room is kept with every chair empty, and put back in one undoable step", async ({ page }) => {
  await seedExampleWedding(page);
  const library: Array<{ id: string; kind: string; name: string; createdAt: string; content: Record<string, unknown> }> = [];
  await page.route("**/api/library", async (route) => {
    if (route.request().method() === "GET") {
      return route.fulfill({ json: { items: library.map(({ content: _content, ...listing }) => listing) } });
    }
    const body = route.request().postDataJSON() as { kind: string; name: string; content: Record<string, unknown> };
    library.unshift({ id: ID, createdAt: "2026-09-28T10:00:00Z", ...body });
    return route.fulfill({ json: { item: library[0] } });
  });
  await page.route(`**/api/library/${ID}`, (route) => route.fulfill({ json: { content: library[0]!.content } }));

  await page.goto("/library");
  const keep = page.getByRole("region", { name: "Keep from Alex & Sam" });
  const room = keep.getByRole("listitem").filter({ hasText: "Room" });
  await room.getByLabel("Name for this room").fill("The Old Granary, fourteen rounds");
  await room.getByRole("button", { name: "Keep" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Kept “The Old Granary, fourteen rounds”.");

  // Nobody from this wedding went with it.
  const guests = Object.keys((await storedDocument(page))["guests"] as object);
  const kept = JSON.stringify(library[0]!.content);
  expect(guests.filter((id) => kept.includes(id))).toEqual([]);

  const item = page.getByRole("region", { name: "Kept" }).getByRole("listitem").filter({ hasText: "The Old Granary, fourteen rounds" });
  await item.getByRole("button", { name: "Use in this wedding" }).click();
  await page.getByRole("dialog", { name: "Use “The Old Granary, fourteen rounds” here?" }).getByRole("button", { name: "Use it" }).click();
  const seated = async () =>
    Object.values((await storedDocument(page))["guests"] as Record<string, { assignedTableId: string | null }>).filter((guest) => guest.assignedTableId).length;
  await expect.poll(seated).toBe(0);

  await page.getByRole("button", { name: "Undo using “The Old Granary, fourteen rounds”" }).click();
  await expect.poll(seated).toBe(97);
});

test("signed out, the library says it is kept on an account", async ({ page }) => {
  await page.route("**/api/library", (route) => route.fulfill({ status: 401, json: { error: "Sign in first." } }));
  await page.goto("/library");
  await expect(page.getByText("The library is kept on your account.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in" }).last()).toHaveAttribute("href", "/login?next=%2Flibrary");
});

test("a venue publishes its tables and a kept room as a page with a link", async ({ page }) => {
  const item = { id: ID, kind: "room", name: "Dinner", createdAt: "2026-09-28T10:00:00Z" };
  let sent: { name: string; stock: unknown[]; layouts: unknown[] } | null = null;
  await page.route("**/api/library", (route) => route.fulfill({ json: { items: [item] } }));
  await page.route(`**/api/library/${ID}`, (route) => route.fulfill({ json: { content: { tables: { a: { id: "a", label: "Table 1", capacity: 8 } } } } }));
  await page.route("**/api/venues", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { page: null } });
    sent = route.request().postDataJSON();
    return route.fulfill({ json: { token: "0123456789abcdef0123456789abcdef" } });
  });
  await page.goto("/your-venue");

  const venue = page.getByRole("region", { name: "Your venue page" });
  await venue.getByLabel("Venue name").fill("The Old Granary");
  await venue.getByRole("button", { name: "Add a table size" }).click();
  await venue.getByLabel("Size", { exact: true }).fill("1.5 m");
  await venue.getByLabel("Add a layout from your kept rooms").selectOption(ID);
  await expect(venue.getByRole("textbox", { name: "Layout" })).toHaveValue("Dinner");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await venue.getByRole("button", { name: "Publish the page" }).click();
  await expect(venue.getByLabel("Link for couples")).toHaveValue(/\/venue\/0123456789abcdef0123456789abcdef$/);
  expect(sent).toMatchObject({ name: "The Old Granary", stock: [{ type: "round", size: "1.5 m", seats: 8, quantity: 10 }], layouts: [{ name: "Dinner" }] });
});

test("a venue hides its page and shows it again on the same link", async ({ page }) => {
  await page.route("**/api/library", (route) => route.fulfill({ json: { items: [] } }));
  const content = { name: "The Old Granary", maxGuests: null, stock: [], layouts: [] };
  await page.route("**/api/venues", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { page: { token: "0123456789abcdef", hidden: false, content } } : route.request().postDataJSON() }),
  );
  await page.goto("/your-venue");
  const link = page.getByLabel("Link for couples");
  const address = await link.inputValue();

  await page.getByRole("button", { name: "Hide the page" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Link for couples (hidden just now)")).toHaveValue(address);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Show the page" }).focus();
  await page.keyboard.press("Enter");
  await expect(link).toHaveValue(address);
});

test("an empty library says the one thing to do first", async ({ page }) => {
  await page.route("**/api/library", (route) => route.fulfill({ json: { items: [] } }));
  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "Your first room" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Draw a room" })).toHaveAttribute("href", "/seating");
  await expect(page.getByText("Nothing here to keep yet.")).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a library still loading shows only that, not the long view it may not need", async ({ page }) => {
  await page.route("**/api/library", () => new Promise(() => {}));
  await page.goto("/library");
  await expect(page.getByText("Loading…")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Keep from/ })).toHaveCount(0);
});
