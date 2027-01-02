import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { openSeating, seedExampleWedding, storedDocument, unassignedCount } from "./wedding";

test.beforeEach(async ({ page }) => {
  await seedExampleWedding(page);
  await openSeating(page);
});

const tables = (page: Page) => page.getByRole("button", { name: / seats taken$/ });
/**
 * Coming, and not yet seated, in the example wedding. Drops go to the top
 * table, which has free seats and is in full view — the bottom row sits under
 * the canvas's own toolbar at this size, and a drop there lands on the toolbar.
 */
const UNSEATED = "Zainab Thistlewood";
const palette = (page: Page) => page.getByRole("group", { name: "Add a table" });

/** Tab until `name` has focus. Fails rather than looping for ever. */
async function tabTo(page: Page, name: RegExp): Promise<void> {
  for (let i = 0; i < 400; i++) {
    await page.keyboard.press("Tab");
    const label = await page.evaluate(() => {
      const el = document.activeElement;
      return el?.getAttribute("aria-label") ?? el?.textContent?.trim() ?? "";
    });
    if (name.test(label)) return;
  }
  throw new Error(`Tab never reached ${name}`);
}

test.describe("from the keyboard", () => {
  test("Enter on a palette item adds that table", async ({ page }) => {
    const before = await tables(page).count();
    await tabTo(page, /^Round$/);
    await page.keyboard.press("Enter");
    await expect(tables(page)).toHaveCount(before + 1);
    await expect(page.getByLabel("Table name")).toBeVisible();
  });

  test("a table can be reached, opened and moved", async ({ page }) => {
    await tabTo(page, /^Table 1, /);
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Table name")).toHaveValue("Table 1");

    const table = page.getByRole("button", { name: /^Table 1, / });
    const before = (await table.boundingBox())!.x;
    await table.focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => (await table.boundingBox())!.x).toBeGreaterThan(before);
  });

  test("a guest can be opened and seated", async ({ page }) => {
    const before = await unassignedCount(page);
    await tabTo(page, new RegExp(`^${UNSEATED}`));
    await page.keyboard.press("Enter");
    const seat = page.getByLabel("Seat at table");
    await seat.selectOption({ label: "Table 13 — 8 free" });
    await expect.poll(() => unassignedCount(page)).toBe(before - 1);
  });

  test("gold petals fall once the last guest who is coming has a seat", async ({ page }) => {
    const petals = page.locator("[class$=_shower]");
    for (const name of ["Bartholomew Pemberton-Blythe", UNSEATED, "Niamh MacIntyre"]) {
      await expect(petals).toHaveCount(0);
      await tabTo(page, new RegExp(`^${name}`));
      await page.keyboard.press("Enter");
      const seat = page.getByLabel("Seat at table");
      await seat.selectOption({ label: (await seat.locator("option", { hasText: /^Table 13 / }).textContent())! });
    }
    await expect(petals).toHaveCount(1);
  });

  test("seating a guest gives the table a ring that spreads", async ({ page }) => {
    const table = page.getByRole("button", { name: /^Table 13, / }).locator("..");
    await expect(table.locator("[class*=seatedPulse]")).toHaveCount(0);
    await tabTo(page, new RegExp(`^${UNSEATED}`));
    await page.keyboard.press("Enter");
    await page.getByLabel("Seat at table").selectOption({ label: "Table 13 — 8 free" });
    await expect(table.locator("[class*=seatedPulse]")).toHaveCount(1);
  });
});

test.describe("with a pointer", () => {
  /** Press, move in steps past the drag threshold, release. */
  async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) {
      await page.mouse.move(from.x + ((to.x - from.x) * i) / 20, from.y + ((to.y - from.y) * i) / 20);
    }
    await page.mouse.up();
  }

  async function guestHandle(page: Page) {
    // Scrolled to first, as a person would: the list is longer than the screen.
    const card = page.getByRole("button", { name: new RegExp(`^${UNSEATED}`) });
    await card.scrollIntoViewIfNeeded();
    const box = (await card.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  // The drop target once sat half a table down and to the right of the table
  // drawn, so the top-left half missed and the floor beside it caught drops.
  test("a guest dropped on the top-left of a table is seated at it", async ({ page }) => {
    const box = (await page.getByRole("button", { name: /^Top table, / }).boundingBox())!;
    const before = await unassignedCount(page);
    await drag(page, await guestHandle(page), { x: box.x + box.width * 0.35, y: box.y + box.height * 0.35 });
    await expect.poll(() => unassignedCount(page)).toBe(before - 1);
  });

  test("a guest dropped on the floor beside a table is not seated", async ({ page }) => {
    const box = (await page.getByRole("button", { name: /^Top table, / }).boundingBox())!;
    const before = await unassignedCount(page);
    await drag(page, await guestHandle(page), { x: box.x + box.width + 12, y: box.y + box.height * 0.75 });
    await page.waitForTimeout(300);
    expect(await unassignedCount(page)).toBe(before);
  });

  test("a table pulled from the palette is carried as the table, centred on the pointer", async ({ page }) => {
    const item = (await page.getByRole("group", { name: "Add a table" }).getByRole("button").first().boundingBox())!;
    await page.mouse.move(item.x + item.width / 2, item.y + item.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(700 + i * 10, 400 + i * 5);
    const carried = page.locator("[class$=_pulled]");
    await expect(carried).toBeVisible();
    await page.waitForTimeout(700); // the pull-out has settled
    const box = (await carried.boundingBox())!;
    expect(box.width).toBeGreaterThan(60);
    expect(box.x + box.width / 2).toBeCloseTo(800, -1);
    expect(box.y + box.height / 2).toBeCloseTo(450, -1);
    await page.mouse.up();
  });

  test("dragging a palette item onto the canvas adds a table", async ({ page }) => {
    const before = await tables(page).count();
    const item = (await palette(page).getByRole("button", { name: /^Round$/ }).boundingBox())!;
    await drag(page, { x: item.x + item.width / 2, y: item.y + item.height / 2 }, { x: 1000, y: 650 });
    await expect(tables(page)).toHaveCount(before + 1);
  });
});

/*
 * Seating keeps no copy: an edit is in the wedding as it is made, and the
 * header's undo — the wedding's one history — takes it back.
 */
test("a table renamed is stored at once, and the header's undo takes it back", async ({ page }) => {
  const topTable = async () =>
    ((await storedDocument(page)).seating.tables as Record<string, { label: string }>)["tbl_mulleqvk1f43i"]!.label;

  await page.getByRole("button", { name: /^Top table, / }).click({ position: { x: 4, y: 4 } });
  await page.getByLabel("Table name").fill("Head table");
  await page.getByLabel("Table name").press("Enter");
  await expect.poll(topTable).toBe("Head table");

  await page.getByRole("button", { name: "Undo rename table" }).click();
  await expect.poll(topTable).toBe("Top table");
  await expect(page.getByLabel("Table name")).toHaveValue("Top table");
});

/*
 * What a pointer does to the room. Each drag is drawn in the window as it
 * moves and written into the wedding once, when it ends, as one step the
 * header's undo takes back.
 */
test.describe("shaping the room with a pointer", () => {
  const TOP_TABLE = "tbl_mulleqvk1f43i";
  const TABLE_1 = "tbl_mulleqvk2se1n";

  const table = async (page: Page, id: string) =>
    (await storedDocument(page)).seating.tables[id] as {
      x: number;
      rotation: number;
      sizeUnits: { diameter?: number };
    };
  const room = async (page: Page) =>
    (await storedDocument(page)).seating.room.spaces[0] as { x: number; y: number };

  /** A point in the room, 1200 by 900 across, on the screen. */
  async function inRoom(page: Page, x: number, y: number) {
    const box = (await page.locator("[data-room-svg] rect").first().boundingBox())!;
    return { x: box.x + (x * box.width) / 1200, y: box.y + (y * box.height) / 900 };
  }

  async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(from.x + ((to.x - from.x) * i) / 10, from.y + ((to.y - from.y) * i) / 10);
    }
    await page.mouse.up();
  }

  const centre = async (page: Page, name: string | RegExp) => {
    const box = (await page.getByRole("button", { name }).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  test("a table dragged across the room is stored where it lands", async ({ page }) => {
    const before = (await table(page, TOP_TABLE)).x;
    // By its corner: its middle is the guests seated at it.
    const box = (await page.getByRole("button", { name: /^Top table, / }).boundingBox())!;
    await drag(page, { x: box.x + 4, y: box.y + 4 }, { x: box.x + 124, y: box.y + 4 });
    await expect.poll(async () => (await table(page, TOP_TABLE)).x).toBeGreaterThan(before);

    await page.getByRole("button", { name: "Undo move table" }).click();
    await expect.poll(async () => (await table(page, TOP_TABLE)).x).toBe(before);
  });

  test("a table's knob turns it", async ({ page }) => {
    await page.getByRole("button", { name: /^Top table, / }).click({ position: { x: 4, y: 4 } });
    const knob = await centre(page, "Rotate table");
    const middle = await inRoom(page, 600, 130);
    // Straight out to the right of the table: a quarter turn.
    await drag(page, knob, { x: middle.x + 200, y: middle.y });
    await expect.poll(async () => (await table(page, TOP_TABLE)).rotation).toBe(90);

    await page.getByRole("button", { name: "Undo rotate table" }).click();
    await expect.poll(async () => (await table(page, TOP_TABLE)).rotation).toBe(0);
  });

  test("a table's handle resizes it", async ({ page }) => {
    const before = (await table(page, TABLE_1)).sizeUnits.diameter!;
    await page.getByRole("button", { name: /^Table 1, / }).click({ position: { x: 4, y: 4 } });
    const handle = await centre(page, "Resize table");
    await drag(page, handle, { x: handle.x + 40, y: handle.y + 40 });
    await expect.poll(async () => (await table(page, TABLE_1)).sizeUnits.diameter).toBeGreaterThan(before);

    await page.getByRole("button", { name: "Undo resize table" }).click();
    await expect.poll(async () => (await table(page, TABLE_1)).sizeUnits.diameter).toBe(before);
  });

  test("a room moved by its grip is stored where it lands", async ({ page }) => {
    // A click on the floor, clear of every table, picks the room.
    const floor = await inRoom(page, 100, 130);
    await page.mouse.click(floor.x, floor.y);
    const grip = await centre(page, "Move Room");
    await drag(page, grip, { x: grip.x + 60, y: grip.y + 60 });
    await expect.poll(async () => (await room(page)).x).toBeGreaterThan(0);

    await page.getByRole("button", { name: "Undo edit space" }).click();
    await expect.poll(async () => (await room(page)).x).toBe(0);
  });

  test("a pillar is put down, then moved", async ({ page }) => {
    const pillars = async () => Object.values((await storedDocument(page)).seating.pillars ?? {}) as Array<{ x: number }>;
    await page.getByRole("button", { name: /^Place a structural pillar/ }).click();
    const spot = await inRoom(page, 100, 130);
    await page.mouse.click(spot.x, spot.y);
    await expect.poll(async () => (await pillars()).length).toBe(1);

    const [placed] = await pillars();
    await drag(page, spot, { x: spot.x + 60, y: spot.y });
    await expect.poll(async () => (await pillars())[0]!.x).toBeGreaterThan(placed!.x);

    await page.getByRole("button", { name: "Undo move pillar" }).click();
    await expect.poll(async () => (await pillars())[0]!.x).toBe(placed!.x);
  });
});

/*
 * The tools that draw on the floor or put something on it work inside a room.
 * The room counted as something already on the canvas, and a press on one
 * went to it — so a zone or a pillar could only be put down off the floor.
 */
test("a zone is drawn on the floor, then moved", async ({ page }) => {
  const zones = async () =>
    Object.values((await storedDocument(page)).seating.zones ?? {}) as Array<{ x: number }>;
  const box = (await page.locator("[data-room-svg] rect").first().boundingBox())!;
  const at = (x: number, y: number) => ({ x: box.x + (x * box.width) / 1200, y: box.y + (y * box.height) / 900 });
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(from.x + ((to.x - from.x) * i) / 10, from.y + ((to.y - from.y) * i) / 10);
    }
    await page.mouse.up();
  };

  await page.getByRole("button", { name: "Draw a zone" }).click();
  await drag(at(40, 430), at(140, 490));
  await expect.poll(async () => (await zones()).length).toBe(1);

  const [drawn] = await zones();
  await drag(at(90, 460), at(150, 460));
  await expect.poll(async () => (await zones())[0]!.x).toBeGreaterThan(drawn!.x);

  await page.getByRole("button", { name: "Undo move zone" }).click();
  await expect.poll(async () => (await zones())[0]!.x).toBe(drawn!.x);
});

// A family's name is edited inside its block's toggle button, as a group's
// is. Checked in a real browser, where an input inside a button is the risk.
test("a family can be renamed by double-clicking its name", async ({ page }) => {
  const panel = page.getByRole("complementary", { name: "Guests" });
  await panel.getByText("Smith", { exact: true }).dblclick();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Smith-Jones");
  await page.keyboard.press("Enter");

  await expect(panel.getByText("Smith-Jones", { exact: true })).toBeVisible();
  await expect
    .poll(async () => Object.values((await storedDocument(page)).seating.families as Record<string, { name: string }>).map((family) => family.name))
    .toContain("Smith-Jones");
});

test("closing a dialog from Share & print puts focus back on that button", async ({ page }) => {
  const trigger = page.getByRole("button", { name: "Share & print" });
  await trigger.press("Enter");
  // Seating's reset must not flatten the shell's classes: each row keeps its room to be pressed.
  expect((await page.getByRole("button", { name: "Export" }).boundingBox())!.height).toBeGreaterThanOrEqual(32);
  await page.getByRole("button", { name: "Export" }).press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("Share my plan leaves guests' names off until they are chosen", async ({ page }) => {
  await page.getByRole("button", { name: "Share & print" }).click();
  await page.getByRole("button", { name: "Share my plan" }).click();
  const picture = page.getByRole("img", { name: "Preview of the seating plan picture" });
  const svg = async () => decodeURIComponent((await picture.getAttribute("src"))!.split(",")[1]!);

  expect(await svg()).not.toContain(UNSEATED);
  await page.getByRole("radio", { name: /Full names/ }).check();
  expect(await svg()).toMatch(/[A-Z][a-z]+ [A-Z][a-z]+/);
});

test("dinner keeps its own seats, and the first sitting keeps its own, after a reload", async ({ page }) => {
  const seated = async () => {
    const doc = await storedDocument(page);
    const count = (tables: Record<string, { assignedGuestIds: Array<string | null> }>) =>
      Object.values(tables).flatMap((table) => table.assignedGuestIds.filter(Boolean)).length;
    const sittings = (doc.sittings?.sittings ?? []) as Array<{ tables: Parameters<typeof count>[0] }>;
    return [count(doc.seating.tables as Parameters<typeof count>[0]), ...sittings.map((sitting) => count(sitting.tables))];
  };
  const [before] = await seated();

  await page.getByRole("button", { name: "Add a sitting" }).click();
  await expect(page.getByLabel("Sitting", { exact: true })).toHaveValue(/sitting/);
  await page.getByLabel("Sitting name").fill("Dinner");
  await page.getByLabel("Sitting name").press("Enter");
  await expect(page.getByRole("option", { name: "Dinner" })).toBeAttached();
  expect((await new AxeBuilder({ page }).include("header, .seating-scope").analyze()).violations).toEqual([]);

  const laid = await tables(page).count();
  await tables(page).first().press("Enter");
  await page.keyboard.press("Delete");
  await page.getByRole("button", { name: "Delete", exact: true }).click();

  await expect.poll(async () => (await seated())[1]).toBeLessThan(before!);
  expect((await seated())[0]).toBe(before);
  const dinner = (await seated())[1];
  await page.reload();
  await openSeating(page);
  await page.getByLabel("Sitting", { exact: true }).selectOption({ label: "Dinner" });
  await expect(tables(page)).toHaveCount(laid - 1);
  expect(await seated()).toEqual([before, dinner]);

  // Printing from a sitting makes that sitting's piece.
  await page.getByRole("button", { name: "Share & print" }).click();
  await page.getByRole("button", { name: "Print & PDF" }).or(page.getByRole("menuitem", { name: "Print & PDF" })).click();
  await expect(page.getByRole("dialog").getByRole("link").first()).toHaveAttribute("href", /&sitting=sitting/);
  await page.keyboard.press("Escape");

  // Charis works on the first sitting, so that is what shows while she is open.
  await page.getByRole("button", { name: /^Ask Charis \(/ }).click();
  await expect(page.getByLabel("Sitting", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Sitting", { exact: true })).toBeDisabled();

  // A printed piece can be made for that sitting.
  await page.goto("/stationery");
  const choice = page.getByRole("navigation", { name: "Pieces" }).getByLabel("Sitting");
  await choice.selectOption({ label: "Dinner" });
  await expect.poll(async () => (await storedDocument(page)).stationery?.pieces[0].sitting).toMatch(/sitting/);
  expect((await new AxeBuilder({ page }).include('nav[aria-label="Pieces"]').analyze()).violations).toEqual([]);
});
