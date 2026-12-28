import type { BrowserContext, Page } from "@playwright/test";
import { shot, expect, test, type Couple, type Person } from "./people";

const open = async (who: Person | BrowserContext, path: string) => {
  const page = await ("context" in who ? who.context : who).newPage();
  await page.goto(path);
  return page;
};
/** The front page once the wedding has arrived from the account. */
const home = async (who: Person) => {
  const page = await open(who, "/");
  await expect(page.getByRole("heading", { name: "Alex & Sam" })).toBeVisible({ timeout: 30_000 });
  return page;
};
/** Invites and shared files are under this row on the front page, closed until asked for. */
const setUp = (page: Page) => page.getByText("Set up and share").click();
const join = async (us: Couple, them: Person, role: "partner" | "planner") => {
  const invite = await us.call("POST", "/api/accounts/invite", { weddingId: us.weddingId, role });
  await them.call("POST", `/api/accounts/invite/${invite.token}`);
};
const addGuest = async (page: Page, first: string, last: string) => {
  await page.getByRole("button", { name: "Add guest" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First name").fill(first);
  await dialog.getByLabel("Last name").fill(last);
  await dialog.getByRole("button", { name: /^Add/ }).first().click();
  await dialog.getByRole("button", { name: "Done" }).click();
};
const guests = async (who: Person) => {
  const page = await open(who, "/guests");
  await expect(page.getByRole("checkbox", { name: "Tick Alex Morgan" })).toBeVisible({ timeout: 30_000 });
  return page;
};
const setVenue = async (who: Person, venue: string) => {
  const page = await open(who, "/settings?tab=wedding");
  const field = page.getByLabel("Venue", { exact: true });
  await expect(field).toHaveValue("The Old Granary", { timeout: 30_000 });
  await field.fill(venue);
  await field.blur();
  await page.waitForTimeout(6000); // links republish a few seconds after a change
  return page;
};
const guestLink = async (us: Couple) => {
  const page = await open(us, "/settings?tab=links");
  await page.getByRole("button", { name: "Publish a link" }).click();
  const field = page.getByLabel("The guest link");
  await expect(field).toHaveValue(/#/, { timeout: 30_000 });
  return { page, url: await field.inputValue() };
};
const findSeat = async (page: Page, name: string) => {
  await page.getByPlaceholder("Your name").fill(name);
};

const PHONE = { width: 390, height: 844 };
const phone = async (context: BrowserContext, url: string) => {
  const page = await context.newPage();
  await page.setViewportSize(PHONE);
  await page.goto(url);
  return page;
};
const rsvpLink = async (us: Couple, answers?: "Add them for me") => {
  const page = await guests(us);
  await page.getByRole("button", { name: "Ask guests to reply" }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  const dialog = page.getByRole("dialog");
  for (let step = 1; step < 7; step++) await dialog.getByRole("button", { name: "Next" }).click();
  if (answers) await dialog.getByText(answers).click();
  await dialog.getByRole("button", { name: "Make my link" }).click();
  const value = () => dialog.locator("input").evaluateAll((all) => (all as HTMLInputElement[]).map((i) => i.value).find((v) => v.includes("/rsvp/")) ?? "");
  await expect.poll(value, { timeout: 30_000 }).toContain("#");
  return { page, url: await value(), dialog };
};
/** A guest picks their name and answers for everyone shown with it. */
const reply = async (page: Page, name: string, answer: "Yes, I will be there" | "No, I can’t make it") => {
  await page.getByLabel("Start typing your name").fill(name);
  await page.getByRole("button", { name }).click();
  const radios = page.getByRole("radio", { name: answer });
  await expect(radios.first()).toBeVisible();
  for (const radio of await radios.all()) await radio.check();
  await page.waitForTimeout(3000); // an answer sent in a blink is refused
  await page.getByRole("button", { name: /^Send (our answers|my answer)$/ }).click();
  await expect(page.getByText(/Your answer is sent/)).toBeVisible({ timeout: 20_000 });
};
const makeSupplierLink = async (us: Couple, team = "Eleanor Vane Photography") => {
  const page = await open(us, "/delegation");
  const make = page.locator("button", { hasText: `Make ${team} a link` });
  await expect(make).toBeAttached({ timeout: 30_000 });
  await page.locator("details").filter({ has: make }).evaluate((d: HTMLDetailsElement) => (d.open = true));
  await make.click();
  const field = page.getByLabel(`${team}'s link`);
  await expect(field).toHaveValue(/#/, { timeout: 30_000 });
  return { page, url: await field.inputValue() };
};
const makeHelperLink = async (us: Couple, name = "Ines Ashdown") => {
  const page = await open(us, "/delegation");
  const make = page.locator("button", { hasText: `Make ${name} a link` });
  await expect(make).toBeAttached({ timeout: 30_000 });
  await page.locator("details").filter({ has: make }).last().locator("summary").last().click();
  await make.click();
  const field = page.getByLabel(`${name}'s link`);
  await expect(field).toHaveValue(/#/, { timeout: 30_000 });
  return { page, url: await field.inputValue() };
};
const publishSite = async (us: Couple, prepare?: (page: Page) => Promise<void>) => {
  const page = await open(us, "/website");
  const publish = page.getByRole("button", { name: "Publish", exact: true });
  await expect(publish).toBeVisible({ timeout: 30_000 });
  await prepare?.(page);
  await publish.click();
  const field = page.getByLabel("Website link", { exact: true });
  await expect(field).toHaveValue(/#/, { timeout: 30_000 });
  return { page, url: await field.inputValue() };
};
const account = async (who: Person) => {
  const page = await open(who, "/settings?tab=account");
  await expect(page.getByRole("heading", { name: "Who has access" })).toBeVisible({ timeout: 30_000 });
  return page;
};

test("Your partner gets the same wedding on their own phone, from a link you send them", async ({ couple, person }) => {
  const us = await couple();
  const mine = await home(us);
  await setUp(mine);
  await mine.getByRole("region", { name: "Invite your partner" }).getByRole("button", { name: "Invite your partner" }).click();
  await mine.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await mine.getByRole("button", { name: "Copy invite" }).click();
  const link = await mine.evaluate(() => navigator.clipboard.readText());
  const partner = await person("partner");
  const theirs = await phone(partner.context, link);
  await theirs.getByRole("button", { name: "Join this wedding" }).click({ timeout: 20_000 });
  await expect(theirs.getByRole("heading", { name: "Alex & Sam" })).toBeVisible({ timeout: 30_000 });
  await shot(theirs, "c1");
});

test("An invite link works once, so a forwarded copy lets nobody else in", async ({ couple, person }) => {
  const us = await couple();
  const invite = await us.call("POST", "/api/accounts/invite", { weddingId: us.weddingId, role: "planner" });
  const first = await person("planner");
  await first.call("POST", `/api/accounts/invite/${invite.token}`);
  const second = await person("stranger");
  const page = await open(second, `/invite/${invite.token}`);
  await page.getByRole("button", { name: /join/i }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText(/invite|link/i, { timeout: 20_000 });
  await shot(page, "c2");
  const { weddings } = await second.call("GET", "/api/accounts/weddings");
  expect(weddings.map((w: any) => w.weddingId)).not.toContain(us.weddingId);
});

test("When two of you change things at once, each change reaches the other and nothing is lost", async ({ couple, person }) => {
  const us = await couple();
  const partner = await person("partner");
  await join(us, partner, "partner");
  const mine = await guests(us);
  const theirs = await guests(partner);
  await Promise.all([addGuest(mine, "Quentin", "Mineadd"), addGuest(theirs, "Rosalind", "Theiradd")]);
  for (const page of [mine, theirs]) {
    await expect(page.getByRole("checkbox", { name: "Tick Quentin Mineadd" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("checkbox", { name: "Tick Rosalind Theiradd" })).toBeVisible({ timeout: 30_000 });
  }
  await mine.reload();
  await expect(mine.getByRole("checkbox", { name: "Tick Rosalind Theiradd" })).toBeVisible({ timeout: 30_000 });
  await expect(mine.getByRole("checkbox", { name: "Tick Quentin Mineadd" })).toBeVisible();
  await mine.getByRole("checkbox", { name: "Tick Rosalind Theiradd" }).scrollIntoViewIfNeeded();
  await shot(mine, "c3");
});

test("When you remove your planner, they lose access at once, on every device", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner, "planner");
  const theirs = await guests(planner);
  const mine = await account(us);
  await mine.getByRole("listitem").filter({ hasText: planner.email }).getByRole("button", { name: "Remove" }).click();
  await mine.getByRole("dialog").getByRole("button", { name: "Remove, keep links" }).click();
  await expect(mine.getByText(`${planner.email} no longer has access.`)).toBeVisible();
  await expect(planner.call("GET", `/api/documents?wedding=${us.weddingId}`)).rejects.toThrow();
  // Their open screen leaves by itself, then the same device opened again.
  await theirs.waitForURL((url) => url.pathname === "/weddings");
  await theirs.reload();
  await theirs.waitForTimeout(15_000);
  await shot(theirs, "c4");
  await expect(theirs.getByRole("checkbox", { name: "Tick Alex Morgan" })).toBeHidden();
});

test("Removing someone and making new links stops the old links they had", async ({ couple, person, anyone }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner, "planner");
  const { url } = await guestLink(us);
  const supplier = await makeSupplierLink(us);
  const mine = await account(us);
  await mine.getByRole("listitem").filter({ hasText: planner.email }).getByRole("button", { name: "Remove" }).click();
  await mine.getByRole("dialog").getByRole("button", { name: "Remove and make new links" }).click();
  await expect(mine.getByText(/Your private links are new/)).toBeVisible({ timeout: 20_000 });
  const old = await (await anyone()).newPage();
  await old.goto(url);
  await expect(old.getByText(/not live/)).toBeVisible({ timeout: 20_000 });
  await shot(old, "c5");
  const oldSheet = await (await anyone()).newPage();
  await oldSheet.goto(supplier.url);
  await expect(oldSheet.getByText(/not live/)).toBeVisible({ timeout: 20_000 });
});

test("If one of you deletes their account, the wedding stays with the other", async ({ couple, person }) => {
  const us = await couple();
  const partner = await person("partner");
  await join(us, partner, "partner");
  const mine = await account(us);
  await mine.getByRole("button", { name: "Delete my account" }).click();
  await mine.getByRole("dialog").getByRole("button", { name: "Delete my account" }).click();
  await mine.waitForURL(/login/, { timeout: 30_000 });
  const theirs = await guests(partner);
  await shot(theirs, "c6");
});

test("Guests reply from a link with no account, and the reply reaches your guest list", async ({ couple, anyone }) => {
  const us = await couple();
  const link = await rsvpLink(us);
  await link.page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
  const guest = await phone(await anyone(), link.url);
  await reply(guest, "Alex Morgan", "No, I can’t make it");
  await link.page.reload();
  await expect(link.page.getByRole("button", { name: /Add to my list|Add all to my list/ }).first()).toBeVisible({ timeout: 30_000 });
  await link.page.getByRole("button", { name: "Add to my list" }).first().click();
  await link.page.getByRole("button", { name: "Edit Alex Morgan" }).click();
  await expect(link.page.getByLabel("Reply from Alex Morgan")).toHaveValue("declined", { timeout: 20_000 });
  await link.page.getByLabel("Reply from Alex Morgan").scrollIntoViewIfNeeded();
  await shot(link.page, "c7");
});

test("Anyone could answer for someone else, so a changed answer waits for your check before your list changes", async ({ couple, anyone }) => {
  const us = await couple();
  const link = await rsvpLink(us, "Add them for me");
  const prankster = await phone(await anyone(), link.url);
  await reply(prankster, "Alex Morgan", "No, I can’t make it");
  await link.page.reload();
  await expect(link.page.getByRole("button", { name: "Add to my list" }).first()).toBeVisible({ timeout: 30_000 });
  await link.page.getByRole("button", { name: "Edit Alex Morgan" }).click();
  await expect(link.page.getByLabel("Reply from Alex Morgan")).toHaveValue("confirmed");
  await shot(link.page, "c8");
});

test("When you take the reply link down, whoever opens it is told it is not live", async ({ couple, anyone }) => {
  const us = await couple();
  const link = await rsvpLink(us);
  await link.dialog.getByRole("button", { name: "Take it down" }).click();
  await link.page.getByRole("dialog").last().getByRole("button", { name: "Take it down" }).click();
  await link.page.waitForTimeout(3000);
  const guest = await phone(await anyone(), link.url);
  await expect(guest.getByText(/not live/)).toBeVisible({ timeout: 20_000 });
  await shot(guest, "c9");
});

test("Guests find their own table from a link, and it stays right when you move them", async ({ couple, anyone }) => {
  const us = await couple();
  const { url } = await guestLink(us);
  const context = await anyone();
  const guest = await phone(context, url);
  await findSeat(guest, "Alex Morgan");
  await expect(guest.getByText("Alex Morgan").first()).toBeVisible({ timeout: 20_000 });
  await expect(guest.getByText(/Table 12/)).toBeHidden();
  const list = await guests(us);
  await list.getByRole("button", { name: "Edit Alex Morgan" }).click();
  await list.getByLabel("Alex Morgan’s table").selectOption({ label: "Table 12 — 7 free" });
  await list.waitForTimeout(8000);
  await guest.reload();
  await findSeat(guest, "Alex Morgan");
  await expect(guest.getByText(/Table 12/).first()).toBeVisible({ timeout: 20_000 });
  await shot(guest, "c10");
});

test("The guest link never shows people who said no, or anyone's dietary needs", async ({ couple, anyone }) => {
  const us = await couple();
  const list = await guests(us);
  await addGuest(list, "Declan", "Saidno");
  await list.getByRole("button", { name: "Edit Declan Saidno" }).click();
  await list.getByLabel("Reply from Declan Saidno").selectOption("declined");
  await list.waitForTimeout(3000);
  const { url } = await guestLink(us);
  const guest = await phone(await anyone(), url);
  await findSeat(guest, "Declan Saidno");
  await guest.waitForTimeout(1000);
  await expect(guest.getByRole("listitem").filter({ hasText: "Declan" })).toHaveCount(0);
  await findSeat(guest, "Charis Smith");
  await expect(guest.getByRole("listitem").filter({ hasText: "Charis Smith" })).toBeVisible();
  await expect(guest.getByText(/dairy/i)).toHaveCount(0);
  await shot(guest, "c11");
});

test("Take the guest link down and everyone who has it, even on a phone that opened it before, sees it is not live", async ({ couple, anyone }) => {
  const us = await couple();
  const { page, url } = await guestLink(us);
  const context = await anyone();
  const guest = await phone(context, url);
  await expect(guest.getByPlaceholder("Your name")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Take it down" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Take it down" }).click();
  await expect(page.getByRole("button", { name: "Publish a link" })).toBeVisible({ timeout: 20_000 });
  await guest.reload();
  await expect(guest.getByText(/not live/)).toBeVisible({ timeout: 20_000 });
  await shot(guest, "c12");
});

test("Guests see nothing of your website until you publish, and then your changes reach them", async ({ couple, anyone }) => {
  const us = await couple();
  const { url } = await publishSite(us);
  const guest = await phone(await anyone(), url);
  await expect(guest.getByText("The Old Granary").first()).toBeVisible({ timeout: 20_000 });
  await setVenue(us, "Marigold Barn");
  await guest.reload();
  await expect(guest.getByText("Marigold Barn").first()).toBeVisible({ timeout: 20_000 });
  await expect(guest.getByText(/dairy-free|£/i)).toHaveCount(0);
  await shot(guest, "c13");
});

test("Add Find your seat to your website and guests find their table from the one link", async ({ couple, anyone }) => {
  const us = await couple();
  await guestLink(us);
  const { url } = await publishSite(us, async (page) => {
    await page.getByRole("button", { name: "Find your seat" }).click();
  });
  const guest = await phone(await anyone(), url);
  await guest.getByPlaceholder("Your name").fill("Alex Morgan", { timeout: 20_000 });
  await expect(guest.getByText("Alex Morgan").first()).toBeVisible({ timeout: 20_000 });
  await expect(guest.getByText(/(Top table|Table \d+)/).first()).toBeVisible({ timeout: 20_000 });
  await shot(guest, "c14");
});

test("Helpers see their own jobs and tick them off, and you see the tick", async ({ couple, anyone }) => {
  const us = await couple();
  const link = await makeHelperLink(us);
  const helper = await phone(await anyone(), link.url);
  const box = helper.getByRole("checkbox", { name: "Buttonholes to the wedding party: done" });
  await expect(box).toBeVisible({ timeout: 20_000 });
  await box.check();
  await helper.waitForTimeout(3000);
  await helper.reload();
  await expect(box).toBeChecked({ timeout: 20_000 });
  await link.page.reload();
  await link.page.getByText("Buttonholes to the wedding party").first().click();
  await expect(link.page.getByText(/(ticked|done).*Ines|Ines.*(ticked|done)/i).first()).toBeVisible({ timeout: 30_000 });
  await shot(link.page, "c15");
});

test("A helper's link never carries the guest list or anyone's dietary needs", async ({ couple, anyone }) => {
  const us = await couple();
  const { url } = await makeHelperLink(us);
  const helper = await phone(await anyone(), url);
  await expect(helper.getByRole("heading", { name: "Your jobs" })).toBeVisible({ timeout: 20_000 });
  const text = await helper.locator("main").innerText();
  expect(text).not.toMatch(/dairy-free|kosher|halal|nut allergy|gluten-free|vegetarian|\bvegan\b|pescatarian/i);
  expect(text).not.toMatch(/@roles\.test|Table \d|£/);
  await shot(helper, "c16");
});

test("A supplier opens their link, sees their timings and confirms, and you see that they did", async ({ couple, anyone }) => {
  const us = await couple();
  const link = await makeSupplierLink(us);
  const supplier = await phone(await anyone(), link.url);
  await supplier.getByRole("button", { name: "Confirm" }).click({ timeout: 20_000 });
  await expect(supplier.getByText(/Confirmed|You confirmed/).first()).toBeVisible({ timeout: 20_000 });
  const again = await open(us, "/delegation");
  const field = again.getByLabel("Eleanor Vane Photography's link");
  await expect(field).toBeAttached({ timeout: 30_000 });
  const panel = again.locator("details").filter({ has: field });
  await panel.evaluate((d: HTMLDetailsElement) => (d.open = true));
  await expect(panel.getByText(/^Confirmed .*\d/).first()).toBeVisible({ timeout: 20_000 });
  await panel.getByText(/^Confirmed .*\d/).first().scrollIntoViewIfNeeded();
  await shot(again, "c17");
});

test("A supplier's link updates when you change your plan, and both of you see their confirmation is out of date", async ({ couple, anyone }) => {
  const us = await couple();
  const link = await makeSupplierLink(us);
  const supplier = await phone(await anyone(), link.url);
  await supplier.getByRole("button", { name: "Confirm" }).click({ timeout: 20_000 });
  await expect(supplier.getByRole("button", { name: "Confirm" })).toBeHidden({ timeout: 20_000 });
  await setVenue(us, "Marigold Barn");
  await supplier.reload();
  await expect(supplier.getByText("Marigold Barn").first()).toBeVisible({ timeout: 20_000 });
  await expect(supplier.getByText(/changed since you confirmed/)).toBeVisible();
  await supplier.getByText(/changed since you confirmed/).scrollIntoViewIfNeeded();
  await shot(supplier, "c18");
  const again = await open(us, "/delegation");
  await expect(again.getByText(/their sheet has changed since/)).toBeAttached({ timeout: 30_000 });
});

test("A supplier's link never carries your guest list or another supplier's details", async ({ couple, anyone }) => {
  const us = await couple();
  const { url } = await makeSupplierLink(us);
  const supplier = await phone(await anyone(), url);
  await expect(supplier.getByRole("button", { name: "Confirm" })).toBeVisible({ timeout: 20_000 });
  const text = await supplier.locator("main").innerText();
  expect(text).not.toMatch(/Smith & Doyle|07700 900318|County Cars|Ivy & Vane|Raghunathan|Alex Morgan|dairy|£/);
  await shot(supplier, "c19");
});

test("A planner can work in your wedding with you, and you see what they change", async ({ couple, person }) => {
  const us = await couple();
  const mine = await account(us);
  await mine.getByRole("radio", { name: "Your planner" }).check();
  await mine.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await mine.getByRole("button", { name: "Copy an invite link" }).click();
  await expect(mine.getByText(/it works once/)).toBeVisible({ timeout: 20_000 });
  const link = await mine.evaluate(() => navigator.clipboard.readText());
  const planner = await person("planner");
  const theirs = await open(planner, link);
  await theirs.getByRole("button", { name: /join/i }).click();
  await expect(theirs.getByRole("button", { name: /join/i })).toBeHidden({ timeout: 30_000 });
  const theirGuests = await guests(planner);
  const myGuests = await guests(us);
  await addGuest(theirGuests, "Penelope", "Byplanner");
  await expect(myGuests.getByRole("checkbox", { name: "Tick Penelope Byplanner" })).toBeVisible({ timeout: 30_000 });
  await myGuests.getByRole("checkbox", { name: "Tick Penelope Byplanner" }).scrollIntoViewIfNeeded();
  await shot(myGuests, "c20");
});

test("Files you and your planner share can be opened and deleted by both of you", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner, "planner");
  const mine = await home(us);
  const section = (page: Page) => page.getByRole("region", { name: "Shared files" });
  await setUp(mine);
  await section(mine).locator("input[type=file]").setInputFiles({ name: "moodboard.txt", mimeType: "text/plain", buffer: Buffer.from("made-up mood board") });
  await expect(section(mine).getByRole("link", { name: "moodboard.txt" })).toBeVisible({ timeout: 20_000 });
  const theirs = await home(planner);
  await setUp(theirs);
  await expect(section(theirs).getByRole("link", { name: "moodboard.txt" })).toBeVisible({ timeout: 20_000 });
  const link = section(theirs).getByRole("link", { name: /moodboard/ });
  const href = await link.getAttribute("href");
  expect((await planner.context.request.get(href!)).ok()).toBeTruthy();
  await link.scrollIntoViewIfNeeded();
  await shot(theirs, "c21");
  await section(theirs).getByRole("button", { name: /Delete moodboard/ }).click();
  await theirs.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await mine.reload();
  await setUp(mine);
  await expect(section(mine).getByRole("link", { name: "moodboard.txt" })).toBeHidden();
});

test("Your planner asks for your yes, you give it, and a later change shows as changed", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner, "planner");
  const theirs = await home(planner);
  const asks = theirs.getByRole("region", { name: "Sign-off" }).getByRole("listitem").filter({ hasText: /seating/i });
  await asks.getByRole("button", { name: "Ask for a yes" }).click();
  await expect(asks.getByRole("button", { name: "Ask for a yes" })).toBeHidden({ timeout: 20_000 });
  const mine = await home(us);
  const row = mine.getByRole("region", { name: "Sign-off" }).getByRole("listitem").filter({ hasText: /seating/i });
  await row.getByRole("button", { name: /Approve the/ }).click();
  await mine.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(row.getByRole("button", { name: /Approve/ })).toBeHidden({ timeout: 20_000 });
  const list = await guests(us);
  await list.getByRole("button", { name: "Edit Alex Morgan" }).click();
  await list.getByLabel("Alex Morgan’s table").selectOption({ label: "Table 12 — 7 free" });
  await list.waitForTimeout(6000);
  await theirs.reload();
  await expect(asks.getByText(/changed/i).first()).toBeVisible({ timeout: 30_000 });
  await asks.scrollIntoViewIfNeeded();
  await shot(theirs, "c22");
});

test("Without an account your wedding is still there when you come back", async ({ anyone }) => {
  const context = await anyone();
  const page = await phone(context, "/guests");
  await page.getByRole("button", { name: /Add guest|Add a guest/ }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First name").fill("Wilhelmina");
  await dialog.getByLabel("Last name").fill("x".repeat(200));
  await dialog.getByRole("button", { name: /^Add/ }).first().click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.waitForTimeout(1500);
  await page.close();
  const back = await phone(context, "/guests");
  await expect(back.getByText(/Wilhelmina/).or(back.locator('[aria-label*="Wilhelmina"]')).first()).toBeAttached({ timeout: 30_000 });
  await shot(back, "c23");
});

test("Sign out and remove it leaves nothing of your wedding on a shared computer", async ({ couple }) => {
  const us = await couple();
  const list = await guests(us);
  await list.waitForTimeout(3000);
  await list.close();
  const mine = await account(us);
  await mine.getByRole("button", { name: "Sign out", exact: true }).click();
  await mine.getByRole("button", { name: "Sign out and remove it" }).click();
  await mine.waitForURL(/login/, { timeout: 30_000 });
  // Whatever a page still saves as it is left would be in here.
  const kept = await mine.evaluate(
    () =>
      new Promise<string[]>((done, fail) => {
        const opening = indexedDB.open("keyval-store");
        opening.onerror = () => fail(opening.error);
        opening.onsuccess = () => {
          const keys = opening.result.transaction("keyval").objectStore("keyval").getAllKeys();
          keys.onsuccess = () => done(keys.result.map(String));
        };
      }),
  );
  expect(kept.filter((key) => key.startsWith("knotwork."))).toEqual([]);
  await mine.goto("/guests");
  await mine.waitForTimeout(4000);
  await shot(mine, "c24");
  await expect(mine.getByRole("checkbox", { name: "Tick Alex Morgan" })).toBeHidden();
  await mine.goto("/");
  await expect(mine.getByRole("heading", { name: "Alex & Sam" })).toBeHidden();
});

test("Check your plan against a venue's tables and Seating warns you when they have too few", async ({ couple, person }) => {
  const us = await couple();
  const venue = await person("venue");
  const { token } = await venue.call("PUT", "/api/venues", { name: "Larkfield Hall", maxGuests: 40, stock: [{ type: "round", size: "5ft", seats: 8, quantity: 2 }], layouts: [] });
  await home(us);
  const page = await open(us, `/venue/${token}`);
  await page.getByRole("link", { name: /check/i }).or(page.getByRole("button", { name: /check/i })).first().click();
  await page.getByRole("button", { name: "Check my plan against these tables" }).click();
  await page.getByRole("link", { name: "Open Seating" }).click();
  await page.getByRole("button", { name: /^Warnings/ }).click({ timeout: 20_000 });
  await expect(page.getByText("Checking against what Larkfield Hall has.")).toBeVisible();
  await shot(page, "c25");
  await expect(page.getByRole("dialog").getByText(/Round tables: your plan has \d+, Larkfield Hall has 2\./)).toBeVisible();
});


