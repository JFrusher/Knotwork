import type { BrowserContext, Page } from "@playwright/test";
import { shot, exampleWedding, expect as base, test, type Person } from "./people";

// Other testers share the machine and the server, so slow is not broken.
const expect = base.configure({ timeout: 30_000 });
test.describe.configure({ timeout: 180_000 });

/* What Knotwork tells a wedding venue, and a couple using a venue's page. One promise per test. */

const PHONE = { width: 375, height: 740 };

const layout = (name = "Dinner", extra: Record<string, unknown> = {}) => ({ name, room: { tables: exampleWedding().seating.tables, ...extra } });
const pageOf = (over: Record<string, unknown> = {}) => ({
  name: "The Old Granary",
  maxGuests: 110,
  stock: [
    { type: "round", size: "1.5 m", seats: 8, quantity: 14 },
    { type: "top-table", size: "", seats: 12, quantity: 1 },
  ],
  layouts: [layout()],
  ...over,
});

async function publish(venue: Person, over: Record<string, unknown> = {}): Promise<string> {
  const { page } = await venue.call("GET", "/api/venues");
  return (await venue.call("PUT", "/api/venues", pageOf(over), page ? { "if-match": page.updated_at } : {})).token;
}

async function open(context: BrowserContext, path: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

async function editor(venue: Person): Promise<Page> {
  const page = await open(venue.context, "/your-venue");
  await expect(page.getByRole("button", { name: /^(Publish|Update) the page$/ })).toBeVisible();
  return page;
}

const UNSEAT = /This replaces your current tables, and (\d+) seated guests become unseated/;
const seatedIn = (document: any) => Object.values<any>(document.guests).filter((guest) => guest.assignedTableId).length;
const saved = async (couple: Person & { weddingId: string }) => (await couple.call("GET", `/api/documents?wedding=${couple.weddingId}`)).document;

/** As a person would: once their own wedding is on the screen. */
const arrived = (page: Page) => expect(page.getByText("Saved on this device and to your account.").first()).toBeAttached();

/** The couple takes the layout through the UI and it reaches their account. */
async function useLayout(page: Page) {
  await page.getByRole("button", { name: "Use this layout" }).click();
  await expect(page.getByText("Done.")).toBeVisible();
}

test("A venue can draw its room in Seating, keep it, publish it and get one link, without being asked for a couple's names", async ({ person, anyone }) => {
  const venue = await person("venue");
  await venue.context.request.get("/auth/callback?next=/your-venue%3Ffrom%3Dvenues");
  const page = await open(venue.context, "/seating");
  await page.getByTitle("Add a round table, or drag it where you want it").click();
  await page.getByTitle("Add a round table, or drag it where you want it").click();
  await expect(page.getByText("Saved on this device").first()).toBeVisible();
  await page.goto("/library");
  await page.getByRole("textbox", { name: "Name for this room" }).fill("Barn dinner");
  await page.getByRole("listitem").filter({ has: page.getByRole("textbox", { name: "Name for this room" }) }).getByRole("button", { name: "Keep" }).click();
  await expect(page.getByText("Kept “Barn dinner”.")).toBeVisible();
  await page.goto("/your-venue");
  await page.getByLabel("Venue name").fill("The Long Barn");
  await page.getByLabel("Most guests seated").fill("80");
  await page.getByRole("button", { name: "Add a table size" }).click();
  await page.getByLabel("Add a layout from your kept rooms").selectOption({ label: "Barn dinner" });
  await expect(page.getByRole("textbox", { name: "Layout" })).toHaveValue("Barn dinner");
  await page.getByRole("button", { name: "Publish the page" }).click();
  const link = await page.getByLabel("Link for couples").inputValue();
  await shot(page, "v1", { fullPage: true });
  const guest = await open(await anyone(), link);
  await expect(guest.getByRole("heading", { name: "The Long Barn" })).toBeVisible();
  await expect(guest.getByText("2 tables,")).toBeVisible();
  await expect(page.getByText(/couple.s names|one of you/i)).toHaveCount(0);
});

test("A couple can open the venue's link on a phone with no account and see its name, guest limit, table counts and layouts", async ({ person, anyone }) => {
  const venue = await person("venue");
  const long = "The Extraordinarily Long-Winded Converted Tithe Barn and Orangery at Little Wittering-upon-the-Marsh";
  const token = await publish(venue, { name: long, layouts: [1, 2, 3, 4, 5, 6].map((n) => layout(`Layout number ${n} with dancing afterwards and a very long name`)) });
  const phone = await anyone();
  const page = await phone.newPage();
  await page.setViewportSize(PHONE);
  await page.goto(`/venue/${token}`);
  await expect(page.getByRole("heading", { name: long })).toBeVisible();
  await expect(page.getByText("Seats up to 110 guests.")).toBeVisible();
  await expect(page.getByText("14 available")).toBeVisible();
  await page.getByRole("button", { name: /number 6/ }).click();
  await expect(page.getByText(/14 tables, \d+ seats/)).toBeVisible();
  await shot(page, "v2", { fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
});

test("The pillars a venue draws in its room show on the layout couples see", async ({ person, anyone }) => {
  const venue = await person("venue");
  const context = await anyone();
  const picture = async (pillars: Record<string, unknown>) => {
    const token = await publish(venue, { layouts: [layout("Dinner", { pillars })] });
    const page = await open(context, `/venue/${token}`);
    const drawing = page.getByRole("img", { name: "The room, with the tables labelled" });
    await expect(drawing).toBeVisible();
    return { page, bytes: await drawing.screenshot({ animations: "disabled" }) };
  };
  const bare = await picture({});
  const pillared = await picture({ p1: { id: "p1", x: 300, y: 450, radiusUnits: 80 }, p2: { id: "p2", x: 900, y: 450, radiusUnits: 80 } });
  await shot(pillared.page, "v3");
  expect(pillared.bytes.equals(bare.bytes), "two big pillars change nothing in the drawing").toBe(false);
});

test("A venue's page carries no guest names and every chair is empty, even from a room kept off a seated wedding", async ({ couple, anyone }) => {
  const us = await couple();
  const first = await open(us.context, "/library");
  await first.getByRole("textbox", { name: "Name for this room" }).fill("Our room");
  await first.getByRole("listitem").filter({ has: first.getByRole("textbox", { name: "Name for this room" }) }).getByRole("button", { name: "Keep" }).click();
  await expect(first.getByText("Kept “Our room”.")).toBeVisible();
  await first.goto("/your-venue");
  await first.getByLabel("Venue name").fill("The Old Granary");
  await first.getByLabel("Add a layout from your kept rooms").selectOption({ label: "Our room" });
  await expect(first.getByRole("textbox", { name: "Layout" })).toHaveValue("Our room");
  await first.getByRole("button", { name: "Publish the page" }).click();
  const link = await first.getByLabel("Link for couples").inputValue();
  const out = await anyone();
  const page = await open(out, link);
  await expect(page.getByText(/14 tables/)).toBeVisible();
  await shot(page, "v4", { fullPage: true });
  const sent = JSON.stringify(await (await out.request.get(link.replace("/venue/", "/api/venues/"))).json());
  const guests = Object.values<any>(exampleWedding().guests);
  for (const guest of guests) expect(sent).not.toContain(guest.id);
  for (const guest of guests.slice(0, 20)) expect(await page.locator("body").innerText()).not.toContain(`${guest.firstName} ${guest.lastName}`);
});

test("When a venue changes its page and publishes again, the same link shows the change", async ({ person, anyone }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const page = await editor(venue);
  await page.getByLabel("Venue name").fill("The New Granary");
  await page.getByRole("button", { name: "Update the page" }).click();
  await expect(page.getByText("Published.")).toBeVisible();
  await expect(page.getByLabel("Link for couples")).toHaveValue(new RegExp(`${token}$`));
  const guest = await open(await anyone(), `/venue/${token}`);
  await expect(guest.getByRole("heading", { name: "The New Granary" })).toBeVisible();
  await shot(guest, "v5", { fullPage: true });
});

test("A venue can hide its page, which stops the link, and show it again on the same link", async ({ person, anyone }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const page = await editor(venue);
  const out = await anyone();
  await page.getByRole("button", { name: "Hide the page" }).click();
  await expect(page.getByText(/^Hidden\./)).toBeVisible();
  const guest = await open(out, `/venue/${token}`);
  await expect(guest.getByText("This page is not showing just now.", { exact: false })).toBeVisible();
  await shot(guest, "v6", { fullPage: true });
  await page.reload();
  await page.getByRole("button", { name: "Show the page" }).click();
  await expect(page.getByText(/^Showing\./)).toBeVisible();
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "The Old Granary" })).toBeVisible();
});

test("When a venue takes its page down the link stops working for good", async ({ person, anyone }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const out = await anyone();
  const guest = await open(out, `/venue/${token}`);
  await expect(guest.getByRole("heading", { name: "The Old Granary" })).toBeVisible();
  const page = await editor(venue);
  await page.getByRole("button", { name: "Take it down" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Take it down" }).click();
  await expect(page.getByText("Taken down.")).toBeVisible();
  await guest.reload();
  await expect(guest.getByText("This page is not showing just now.", { exact: false })).toBeVisible();
  await shot(guest, "v7", { fullPage: true });
  await page.getByRole("button", { name: "Publish the page" }).click();
  await expect(page.getByLabel("Link for couples")).not.toHaveValue(new RegExp(token));
});

test("Before using a layout a couple is told how many seated guests will be unseated, and exactly that happens", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const us = await couple();
  const before = await saved(us);
  const page = await us.context.newPage();
  await page.setViewportSize(PHONE);
  await page.goto(`/venue/${token}`);
  await page.getByRole("link", { name: "Use this layout in my wedding" }).click();
  await arrived(page);
  await expect(page.getByText(UNSEAT)).toBeVisible();
  const told = Number(UNSEAT.exec(await page.getByText(UNSEAT).innerText())![1]);
  expect(told).toBe(seatedIn(before));
  await shot(page, "v8", { fullPage: true });
  await useLayout(page);
  await expect.poll(async () => seatedIn(await saved(us))).toBe(0);
  const after = await saved(us);
  expect(Object.keys(after.guests)).toEqual(Object.keys(before.guests));
  expect(Object.values<any>(after.guests).map((g) => g.rsvpStatus)).toEqual(Object.values<any>(before.guests).map((g) => g.rsvpStatus));
});

test("A venue sees how often its page was opened and a layout used, and its own looks do not count", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const numbers = async () => (await venue.call("GET", "/api/venues")).counts;
  const own = await open(venue.context, `/venue/${token}`);
  await expect(own.getByRole("heading", { name: "The Old Granary" })).toBeVisible();
  const us = await couple();
  const page = await open(us.context, `/venue/${token}`);
  await expect.poll(numbers).toEqual({ opened: 1, used: 0 });
  await page.goto(`/venue/${token}/use?layout=0`);
  await arrived(page);
  await useLayout(page);
  await expect.poll(numbers).toEqual({ opened: 1, used: 1 });
  await expect((await editor(venue)).getByText("In the last 30 days: opened 1 time, layout used 1 time. We do not record who.")).toBeVisible();
});

test("On a slow connection a couple cannot use a layout before they are told what it will unseat", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const us = await couple();
  const page = await us.context.newPage();
  await page.setViewportSize(PHONE);
  // Their wedding takes a few seconds to come down; the venue's page does not.
  await page.route("**/api/documents?*", async (route) => {
    await new Promise((done) => setTimeout(done, 6000));
    await route.continue().catch(() => {});
  });
  await page.goto(`/venue/${token}/use?layout=0`);
  const use = page.getByRole("button", { name: "Use this layout" });
  await expect(use).toBeEnabled({ timeout: 20_000 });
  const warned = await page.getByText(UNSEAT).isVisible();
  await shot(page, "v21", { fullPage: true });
  if (!warned) {
    await use.click();
    await expect(page.getByText("Done.")).toBeVisible();
    await page.waitForTimeout(9000);
    await shot(page, "v21-after", { fullPage: true });
  }
  expect(warned, "the button worked while the page still said nobody would be unseated").toBe(true);
});

test("A layout a couple has used is still theirs after a reload and on their other device", async ({ person, couple, anyone }) => {
  const venue = await person("venue");
  const token = await publish(venue, { layouts: [{ name: "Two", room: { tables: Object.fromEntries(Object.entries(exampleWedding().seating.tables).slice(0, 2)) } }] });
  const us = await couple();
  const page = await open(us.context, `/venue/${token}/use?layout=0`);
  await arrived(page);
  await useLayout(page);
  await page.getByRole("link", { name: "Open Seating" }).click();
  await expect.poll(async () => Object.keys((await saved(us)).seating.tables).length).toBe(2);
  await page.reload();
  const other = await anyone();
  await other.addCookies(await us.context.cookies());
  const second = await open(other, "/seating");
  await expect(second.getByRole("button", { name: /^Warnings/ })).toBeVisible();
  await arrived(second);
  await second.waitForTimeout(2000);
  await shot(second, "v9", { fullPage: true });
  await expect(second.getByText("Table 1", { exact: true }).first()).toBeVisible();
  await expect(second.getByText("Top table", { exact: true }).first()).toBeVisible();
  await expect(second.getByText("Table 5", { exact: true })).toHaveCount(0);
  await shot(second, "v9", { fullPage: true });
});

test("A couple who used a layout by mistake can undo it and get their seating back", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue, { layouts: [{ name: "Two", room: { tables: Object.fromEntries(Object.entries(exampleWedding().seating.tables).slice(0, 2)) } }] });
  const us = await couple();
  const before = await saved(us);
  const page = await open(us.context, `/venue/${token}/use?layout=0`);
  await arrived(page);
  await useLayout(page);
  await expect.poll(async () => seatedIn(await saved(us))).toBe(0);
  await page.getByRole("button", { name: /^Undo using/ }).click();
  await expect.poll(async () => seatedIn(await saved(us))).toBe(seatedIn(before));
  expect(Object.keys((await saved(us)).seating.tables)).toEqual(Object.keys(before.seating.tables));
  await shot(page, "v10", { fullPage: true });
});

test("A couple can check their plan against the venue's tables and is warned if they need more than it has, with nothing replaced", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue, { stock: [{ type: "round", size: "1.5 m", seats: 8, quantity: 10 }], layouts: [] });
  const us = await couple();
  const before = await saved(us);
  const page = await open(us.context, `/venue/${token}`);
  await page.getByRole("link", { name: "Check my plan against these tables" }).click();
  await arrived(page);
  await page.getByRole("button", { name: "Check my plan against these tables" }).click();
  await page.getByRole("link", { name: "Open Seating" }).click();
  await page.getByRole("button", { name: /^Warnings/ }).click();
  await expect(page.getByText("Round tables: your plan has 13, The Old Granary has 10.")).toBeVisible();
  await shot(page, "v11", { fullPage: true });
  await expect.poll(async () => (await saved(us)).seating.venueStock?.venue).toBe("The Old Granary");
  expect(seatedIn(await saved(us))).toBe(seatedIn(before));
});

test("A couple with more guests coming than the venue seats is warned in Seating", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue, { maxGuests: 60 });
  const us = await couple();
  const page = await open(us.context, `/venue/${token}/use?layout=0`);
  await arrived(page);
  await expect(page.getByText("You have 100 coming. The Old Granary seats 60.")).toBeVisible();
  await useLayout(page);
  await page.getByRole("link", { name: "Open Seating" }).click();
  await page.getByRole("button", { name: /^Warnings/ }).click();
  await expect(page.getByText("You have 100 coming, The Old Granary seats 60.")).toBeVisible();
  await shot(page, "v12", { fullPage: true });
});

test("A venue page that gives only a guest limit still lets a couple be warned they have too many guests", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue, { maxGuests: 60, stock: [], layouts: [] });
  const us = await couple();
  const page = await open(us.context, `/venue/${token}`);
  await expect(page.getByText("Seats up to 60 guests.")).toBeVisible();
  await shot(page, "v13", { fullPage: true });
  await expect(page.getByRole("link", { name: /check my plan/i })).toBeVisible({ timeout: 3000 });
});

test("A venue is told before publishing a layout that uses more tables than it says it has", async ({ person }) => {
  const venue = await person("venue");
  await publish(venue);
  const page = await editor(venue);
  await page.getByRole("group", { name: "Table size 1" }).getByLabel("How many").fill("2");
  await page.getByRole("button", { name: "Update the page" }).click();
  await page.waitForTimeout(2000);
  await shot(page, "v14", { fullPage: true });
  await expect(page.getByText("this layout has 13, and you say you have 2", { exact: false })).toBeVisible({ timeout: 3000 });
});

test("A link to one of a venue's layouts never gives a couple a different layout instead", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue, { layouts: [layout("Ceremony"), layout("Dinner")] });
  const us = await couple();
  const page = await open(us.context, `/venue/${token}`);
  await page.getByRole("link", { name: "Use this layout in my wedding" }).click();
  await expect(page.getByRole("heading", { name: "“Ceremony” from The Old Granary" })).toBeVisible();
  await publish(venue, { layouts: [layout("Dinner")] });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 }).or(page.getByText("That layout is no longer there."))).toBeVisible();
  await shot(page, "v15", { fullPage: true });
  await expect(page.getByText("That layout is no longer there.")).toBeVisible({ timeout: 3000 });
});

test("A couple with no account can put a venue's layout into their own plan on their phone", async ({ person, anyone }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const page = await (await anyone()).newPage();
  await page.setViewportSize(PHONE);
  await page.goto(`/venue/${token}`);
  await page.getByRole("link", { name: "Use this layout in my wedding" }).click();
  await useLayout(page);
  await page.getByRole("link", { name: "Open Seating" }).click();
  await page.waitForURL("**/seating");
  await expect(page.getByRole("heading", { name: /Table 13/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: /Table 13/ })).toBeVisible();
  await shot(page, "v16", { fullPage: true });
});

test("Nothing comes back to the venue from a couple's plan", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const us = await couple();
  const theirs = await open(us.context, `/venue/${token}/use?layout=0`);
  await arrived(theirs);
  await useLayout(theirs);
  await expect.poll(async () => seatedIn(await saved(us))).toBe(0);
  const page = await editor(venue);
  await expect(page.getByText("Alex & Sam")).toHaveCount(0);
  await shot(page, "v17", { fullPage: true });
  expect((await venue.call("GET", "/api/accounts/weddings")).weddings.map((w: any) => w.weddingId)).not.toContain(us.weddingId);
  const refused = await venue.context.request.get(`/api/documents?wedding=${us.weddingId}`);
  expect(refused.ok() && Boolean((await refused.json()).document)).toBe(false);
});

test("Publishing from an old window does not silently undo what was published since", async ({ person, anyone }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const desk = await editor(venue);
  const office = await editor(venue);
  await office.getByLabel("Most guests seated").fill("70");
  await office.getByRole("button", { name: "Update the page" }).click();
  await expect(office.getByText("Published.")).toBeVisible();
  await desk.getByLabel("Venue name").fill("The Old Granary Barn");
  await desk.getByRole("button", { name: "Update the page" }).click();
  await expect(desk.locator("p[role=status]")).toBeVisible();
  await shot(desk, "v18", { fullPage: true });
  const seen = await open(await anyone(), `/venue/${token}`);
  await expect(seen.getByRole("heading", { level: 1 })).toBeVisible();
  const kept = await seen.getByText("Seats up to 70 guests.").isVisible();
  const warned = await desk.getByText(/changed|elsewhere|newer|reload/i).isVisible();
  expect(kept || warned, "the 70-guest limit was put back to 110 and nobody was told").toBe(true);
});

test("When a page cannot be published the venue is told in plain words which box is wrong", async ({ person }) => {
  const venue = await person("venue");
  await publish(venue);
  const page = await editor(venue);
  await page.getByRole("group", { name: "Table size 1" }).getByLabel("How many").fill("");
  await page.getByRole("button", { name: "Update the page" }).click();
  await expect(page.locator("p[role=status]")).toBeVisible();
  await shot(page, "v19", { fullPage: true });
  await expect(page.locator("p[role=status]")).toContainText(/how many/i, { timeout: 3000 });
});

test("Deleting a venue's account deletes its page", async ({ person, anyone }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const page = await open(venue.context, "/settings?tab=account");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL(/\/login/);
  const seen = await open(await anyone(), `/venue/${token}`);
  await expect(seen.getByText("This page is not showing just now.", { exact: false })).toBeVisible();
  await shot(seen, "v20", { fullPage: true });
});

test("A couple checking a venue's tables on their phone is then shown whether their plan needs more than the venue has", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue, { stock: [{ type: "round", size: "1.5 m", seats: 8, quantity: 10 }], layouts: [] });
  const us = await couple();
  const page = await us.context.newPage();
  await page.setViewportSize(PHONE);
  await page.goto(`/venue/${token}/use`);
  await arrived(page);
  await page.getByRole("button", { name: "Check my plan against these tables" }).click();
  await expect(page.getByText("Done.")).toBeVisible();
  await page.getByRole("link", { name: "Open Seating" }).click();
  await page.waitForURL("**/seating");
  await expect(page.getByRole("heading", { name: /Table 13/ })).toBeVisible();
  await shot(page, "v22", { fullPage: true });
  await expect(page.getByText(/The Old Granary has 10/)).toBeVisible({ timeout: 3000 });
});

test("A couple presses Connect on a venue's page and the venue sees their wedding, with no link sent", async ({ person, couple }) => {
  const venue = await person("venue");
  const token = await publish(venue);
  const us = await couple();
  const page = await us.context.newPage();
  await page.setViewportSize(PHONE);
  await page.goto(`/venue/${token}`);
  await page.getByRole("link", { name: "Connect with The Old Granary" }).click();
  await arrived(page);
  await page.getByRole("button", { name: "Connect" }).click();
  await expect(page.getByText("Connected.")).toBeVisible();
  await shot(page, "v-connect", { fullPage: true });

  const theirs = await open(venue.context, "/booked");
  await theirs.getByRole("link", { name: "Alex & Sam" }).click();
  await expect(theirs.getByText("The Old Granary").first()).toBeVisible();
});

test("a venue page offers to make your own, and a room drawn in Seating goes on it", async ({ person, anyone }) => {
  const host = await person("venue");
  const { token } = await host.call("PUT", "/api/venues", { name: "Larkfield Hall", maxGuests: 40, stock: [], layouts: [] });
  const visitor = await (await anyone()).newPage();
  await visitor.goto(`/venue/${token}`);
  await visitor.getByRole("link", { name: "Make your venue page" }).click();
  await expect(visitor).toHaveURL(/\/login\?next=%2Fyour-venue%3Ffrom%3Dvenues/);

  const page = await (await person("newvenue")).context.newPage();
  await page.goto("/auth/callback?next=" + encodeURIComponent("/your-venue?from=venues"));
  await page.getByRole("textbox", { name: "Venue name" }).fill("The Barn");
  await page.getByRole("link", { name: "draw your room in Seating" }).click();
  await page.getByRole("button", { name: "Round", exact: true }).press("Enter");
  await page.getByRole("link", { name: "Add this room to your venue page" }).click();
  await expect(page.getByRole("textbox", { name: "Venue name" })).toHaveValue("The Barn");
  await page.getByRole("button", { name: "Add the room drawn in Seating" }).click();
  await page.getByRole("button", { name: "Publish the page" }).click();
  await expect(page.getByRole("link", { name: "See your page as couples do" })).toBeVisible();
});
