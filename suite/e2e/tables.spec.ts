import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

type Item = { name: string; x: number; y: number; width: number };
const setups = async (page: Parameters<typeof storedDocument>[0]) =>
  ((await storedDocument(page)).tableSetups?.setups ?? []) as Array<{ place: Item[]; tableIds: string[] }>;
const plate = async (page: Parameters<typeof storedDocument>[0]) => (await setups(page))[0]!.place.find((item) => item.name === "Plate")!;

/*
 * A place is designed once. Moving its plate from any chair moves it at all of
 * them, and the list of what is needed counts every chair of the tables chosen.
 */
test("a place designed once is laid at every chair, by keyboard and by dragging", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/tables");
  await page.getByRole("button", { name: "Simple" }).click();

  const table = page.getByRole("group", { name: "Simple: the whole table" });
  await table.getByRole("button", { name: "Plate" }).focus();
  // The one the keyboard reaches is at the top chair, which faces down: up on screen is towards that diner.
  const before = (await table.getByRole("button", { name: "Plate" }).boundingBox())!.y;
  await page.keyboard.press("ArrowUp");
  await expect.poll(async () => (await plate(page)).y).toBe(13.5);
  expect((await table.getByRole("button", { name: "Plate" }).boundingBox())!.y).toBeLessThan(before);

  // A size half typed is kept when something else is picked.
  await page.getByRole("spinbutton", { name: "Width (cm)" }).fill("27");
  await table.getByRole("button", { name: "Flowers" }).click();
  await expect.poll(async () => (await plate(page)).width).toBe(27);

  const box = (await table.getByRole("button", { name: "Flowers" }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => ((await setups(page))[0] as unknown as { middle: Item[] }).middle[0]!.x).toBeGreaterThan(5);

  await page.getByRole("checkbox").first().check();
  await expect.poll(async () => (await setups(page))[0]!.tableIds.length).toBe(1);
  await expect(page.getByRole("heading", { name: "You need, for 1 table" })).toBeVisible();

  await page.getByLabel("Tablecloth", { exact: true }).fill("#334455");
  await expect.poll(async () => ((await setups(page))[0] as unknown as { cloth: string }).cloth).toBe("#334455");
  await page.getByRole("button", { name: "Usual tablecloth" }).press("Enter");
  await expect(page.getByLabel("Tablecloth", { exact: true })).toBeFocused();
  await expect.poll(async () => (await setups(page))[0]).not.toHaveProperty("cloth");

  await page.getByRole("button", { name: "One place" }).click();
  await expect(page.getByRole("group", { name: "Simple: one place" })).toBeVisible();
});

test("the venue's document, the list and a picture each download", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/tables");
  await page.getByRole("button", { name: "Simple" }).click();
  await page.getByRole("button", { name: "List of what’s needed" }).click();
  await expect(page.getByText("There is nothing to count yet")).toBeVisible();
  await page.getByRole("button", { name: "Lay every table this way" }).click();
  for (const [button, file] of [["Everything for the venue", /-tables-for-the-venue\.pdf$/], ["List of what’s needed", /-tables\.csv$/], ["Picture of this", /-simple\.png$/]] as const) {
    const saved = page.waitForEvent("download");
    await page.getByRole("button", { name: button }).click();
    expect((await saved).suggestedFilename()).toMatch(file);
  }
});

test("a phone is not shown the tool before its switch is on", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page);
  await page.goto("/stationery");
  await expect(page.getByRole("link", { name: "Boxes" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tables" })).toHaveCount(0);
});

const THEIRS = { event: { coupleNames: "Jo & Kit", date: "2028-06-10" } };
const seat = (id: string, kind: string, name: string, x: number, y: number, size: number) => ({ id, kind, name, x, y, width: size, height: size, turn: 0, colour: "", brings: "venue", note: "" });

test("a couple is shown the table laying itself, tries it, and is not told twice", async ({ page }) => {
  await seedExampleWedding(page, ["seating", "tables"], THEIRS);
  await page.goto("/");
  const card = page.getByRole("region", { name: "New: lay your tables" });
  await expect(card.getByRole("img")).toBeVisible();
  await card.getByRole("button", { name: "Play again" }).click();
  expect((await new AxeBuilder({ page }).include("section[aria-label='New: lay your tables']").analyze()).violations).toEqual([]);
  await card.getByRole("button", { name: "Lay ours" }).click();
  await expect(page).toHaveURL(/\/tables$/);
  await expect(page.getByRole("heading", { name: "Lay your tables" })).toBeVisible();

  await page.goto("/");
  await card.getByRole("button", { name: "Not now" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("region", { name: "Where things stand" })).toBeVisible();
  await expect(card).toHaveCount(0);
});

test("Charis shows how a table is laid, and lays the tables she was asked to, but the one unticked", async ({ page }) => {
  const laid = [{ id: "s1", name: "Garden", place: [seat("p", "plate", "Plate", 0, 14, 27)], middle: [], tableIds: ["none"] }];
  await seedExampleWedding(page, ["seating", "tables"], { ...THEIRS, tableSetups: { setups: laid } });
  await page.route("**/api/assistant", (route) =>
    route.fulfill({ contentType: "application/x-ndjson", body: `${JSON.stringify({ text: "Here it is. [[show:setup:T1]] [[action:lay-tables|T1]]" })}\n` }));
  await page.goto("/tables");
  await page.getByRole("button", { name: /^Ask Charis/ }).click();
  const charis = page.getByRole("region", { name: "Charis, your wedding assistant" });
  await charis.getByRole("textbox").fill("Lay every table the garden way");
  await page.keyboard.press("Enter");
  await expect(charis.getByRole("img", { name: "Garden: the whole table" })).toBeVisible();
  // The card fades in around the picture: axe must not read its rows and button half there.
  const lay = charis.getByRole("button", { name: /^Lay all \d+/ });
  await expect(lay).toBeVisible();
  await expect.poll(() => charis.locator("li").or(lay).evaluateAll((all) =>
    all.filter((el) => {
      for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).opacity !== "1") return true;
      return false;
    }).length)).toBe(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await charis.getByRole("checkbox").first().uncheck();
  await lay.click();
  await expect.poll(async () => (await setups(page))[0]!.tableIds.length).toBeGreaterThan(5);
});

test("the Binder says how each table is laid, and keeps what was checked on this phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page, ["seating", "tables", "binder"], THEIRS);
  const ids = await page.evaluate(async () => Object.keys((await (await fetch("/fixtures/example-wedding.knotwork.json")).json()).seating.tables));
  const laid = [{ id: "s1", name: "Garden", place: [seat("p", "plate", "Plate", 0, 14, 27)], middle: [seat("f", "flowers", "Flowers", 0, 0, 20)], tableIds: ids.slice(0, 2) }];
  await seedExampleWedding(page, ["seating", "tables", "binder"], { ...THEIRS, tableSetups: { setups: laid } });
  await page.goto("/binder");
  const part = page.getByRole("navigation", { name: "The Binder" }).getByRole("button", { name: "Tables" });
  await part.click();
  const tables = page.getByRole("region", { name: "The tables" });
  await tables.getByRole("checkbox").first().check();
  await expect(tables).toContainText("1 of 2 checked");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.reload();
  await part.click();
  await expect(tables).toContainText("1 of 2 checked");
});

test("with Tables added, a table in Seating takes a hire size by name, and not one its chairs would not fit", async ({ page }) => {
  await seedExampleWedding(page, ["seating", "tables"]);
  await page.goto("/seating");
  // A new round seats eight: a 3 ft top cannot hold their chairs, a 5 ft one can.
  const tables = page.getByRole("button", { name: /seats taken$/ });
  await expect(tables.first()).toBeVisible();
  const before = await tables.count();
  await page.getByRole("button", { name: "Round", exact: true }).click();
  await expect(tables).toHaveCount(before + 1);
  await page.getByRole("button", { name: /^Table \d+, 0 of 8 seats taken$/ }).last().press("Enter");
  const sizes = page.getByRole("group", { name: "Standard sizes" });
  await expect(sizes.getByRole("button", { name: "3 ft" })).toBeDisabled();
  await sizes.getByRole("button", { name: "5 ft" }).click();
  await expect(sizes.getByRole("button", { name: "5 ft" })).toHaveAttribute("aria-pressed", "true");
  expect((await new AxeBuilder({ page }).include("[aria-label='Standard sizes']").analyze()).violations).toEqual([]);
});

test("with Tables added, a ready-made layout is laid from the keyboard and undone as one", async ({ page }) => {
  await seedExampleWedding(page, ["seating", "tables"]);
  await page.goto("/seating");
  const tables = page.getByRole("button", { name: /seats taken$/ });
  await expect(tables.first()).toBeVisible();
  const before = await tables.count();
  await page.getByRole("button", { name: "Table layouts" }).press("Enter");
  await expect(page.getByRole("button", { name: "U shape" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "U shape" }).press("Enter");
  await expect(tables).toHaveCount(before + 7);
  await page.screenshot({ path: "test-results/u-shape.png" });
  await page.keyboard.press("ControlOrMeta+z");
  await expect(tables).toHaveCount(before);
});

test("what the couple brings to the tables can be packed as a box", async ({ page }) => {
  const place = [seat("f", "favour", "Favour", 0, 0, 5)].map((item) => ({ ...item, brings: "us" }));
  const table = { id: "t1", label: "Table 1", type: "round", capacity: 8, x: 200, y: 200, rotation: 0, assignedGuestIds: [] };
  await seedExampleWedding(page, ["seating", "tables", "boxes"], { seating: { tables: { t1: table } }, tableSetups: { setups: [{ id: "s1", name: "Ours", place, middle: [], tableIds: ["t1"] }] } });
  await page.goto("/boxes");
  await page.getByRole("button", { name: "Add the table things" }).press("Enter");
  await page.getByRole("button", { name: /Things for the tables/ }).click();
  await expect(page.getByRole("spinbutton", { name: "How many of Favour" })).toHaveValue("8");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("Delegation offers a job to set the tables, from the keyboard", async ({ page }) => {
  const place = [seat("p", "plate", "Plate", 0, 0, 25)];
  const table = { id: "t1", label: "Table 1", type: "round", capacity: 8, x: 200, y: 200, rotation: 0, assignedGuestIds: [] };
  await seedExampleWedding(page, ["seating", "tables", "delegation"], { seating: { tables: { t1: table } }, tableSetups: { setups: [{ id: "s1", name: "Ours", place, middle: [], tableIds: ["t1"] }] } });
  await page.goto("/delegation");
  await page.getByRole("button", { name: "Add “Set the tables”" }).press("Enter");
  await expect(page.getByRole("textbox", { name: "Job", exact: true })).toHaveValue("Set the tables");
  await expect(page.getByRole("button", { name: /^Set the tables nobody yet/ })).toBeFocused();
  await expect(page.getByRole("button", { name: "Unlink Ours" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a name card is drawn at the size Stationery prints it, and says so", async ({ page }) => {
  const piece = { id: "place-cards", name: "Place cards", designId: "place-card-classic", card: { widthMm: 85, heightMm: 55, fold: "none", foldPositionMm: 27.5, bleedMm: 0 }, template: { elements: [] } };
  await seedExampleWedding(page, ["seating", "tables"], { stationery: { version: 3, pieces: [piece] }, tableSetups: { setups: [{ id: "s1", name: "Ours", place: [seat("c", "card", "Name card", -7, 31, 9)].map((item) => ({ ...item, height: 4 })), middle: [], tableIds: [] }] } });
  await page.goto("/tables");
  await page.getByRole("group", { name: "Ours: the whole table" }).getByRole("button", { name: "Name card" }).focus();
  await expect(page.getByRole("spinbutton", { name: "Width (cm)" })).toHaveValue("8.5");
  await expect(page.getByText("The size of your place cards")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a setup taken from a venue says when theirs changes, and takes theirs by keyboard", async ({ page }) => {
  const token = "0123456789abcdef0123456789abcdef";
  const plate = { kind: "plate", name: "Plate", x: 0, y: 14, width: 27, height: 27, turn: 0, colour: "", brings: "venue" };
  const from = { token, venue: "The Old Granary", name: "Garden", taken: JSON.stringify({ name: "Garden", place: [plate], middle: [] }) };
  await page.route(`**/api/venues/${token}`, (route) =>
    route.fulfill({ json: { page: { name: "The Old Granary", maxGuests: null, stock: [], layouts: [], setups: [{ name: "Garden", place: [{ ...plate, name: "Charger" }], middle: [] }] } } }),
  );
  const taken = [{ id: "s1", name: "Garden", place: [{ id: "p", ...plate }], middle: [], tableIds: [], from }];
  await seedExampleWedding(page, ["seating", "tables"], { ...THEIRS, tableSetups: { setups: taken } });
  await page.goto("/tables");

  const news = page.getByText("The Old Granary has changed this setup since you took it.");
  await expect(news).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Use their new one" }).press("Enter");
  await expect(news).toHaveCount(0);
  await expect.poll(async () => (await setups(page))[0]!.place[0]!.name).toBe("Charger");
});
