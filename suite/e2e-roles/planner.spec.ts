import { proofPath, shot, expect as base, test, type Person, type Couple } from "./people";
import type { Page } from "@playwright/test";

/* Promises made to a wedding planner, one test each. */

const expect = base.configure({ timeout: 20_000 });
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function weddingsPage(planner: Person) {
  const page = await planner.context.newPage();
  await page.goto("/weddings");
  await expect(page.getByRole("button", { name: "New enquiry" })).toBeEnabled();
  return page;
}

/** A planner on a couple's example wedding. */
async function join(couple: Couple, person: Person, role = "planner") {
  const invite = await couple.call("POST", "/api/accounts/invite", { weddingId: couple.weddingId, role });
  await person.call("POST", `/api/accounts/invite/${invite.token}`);
}

async function enquiry(page: Page, names: string, more: (panel: ReturnType<Page["getByRole"]>) => Promise<void> = async () => {}) {
  await page.getByRole("button", { name: "New enquiry" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Names").fill(names);
  await more(panel);
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel).toBeHidden();
}

const record = async (page: Page, names: string) => {
  await page.getByRole("listitem").filter({ hasText: names }).getByRole("button", { name: "Client record" }).last().click();
  return page.getByRole("dialog");
};

async function brand(planner: Person) {
  const page = await weddingsPage(planner);
  await page.getByText("Your settings").click();
  await page.getByRole("button", { name: "Your name and logo" }).click();
  await page.getByRole("dialog").getByLabel("Business name").fill("Fern & Field Weddings");
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  return page;
}

/** Invites and shared files are under this row on the front page, closed until asked for. */
const setUp = (page: Page) => page.getByText("Set up and share").click();

async function startClient(page: Page, a: string, b: string, date = day(200)) {
  await page.getByRole("button", { name: "Start a client’s wedding" }).click();
  await page.getByLabel("One of the couple").fill(a);
  await page.getByLabel("The other").fill(b);
  await page.getByLabel("The date, if you have one").fill(date);
  await page.getByRole("button", { name: "Open their wedding" }).click();
  const later = page.getByRole("button", { name: "Not now" });
  await Promise.race([later.click().catch(() => {}), page.waitForURL((u) => u.pathname === "/", { timeout: 20_000 }).catch(() => {})]);
  await page.waitForURL((u) => u.pathname === "/", { timeout: 20_000 });
}

/** Back to the list, once the couple's names have reached the account. Returns how long that took. */
async function listed(page: Page, name: string) {
  const from = Date.now();
  await expect(async () => {
    await page.goto("/weddings");
    await base(page.getByRole("region", { name: /Coming up|Done/ })).toContainText(name, { timeout: 4000 });
  }).toPass({ timeout: 40_000 });
  return Date.now() - from;
}

test("Starting a client's wedding gives the planner that one wedding, with the couple's names and date, and none of their own", async ({ person }) => {
  const planner = await person("planner");
  const page = await weddingsPage(planner);
  await startClient(page, "Priya", "Tom");
  await listed(page, "Priya");
  await expect(page.getByRole("region", { name: "Coming up" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("region", { name: "Coming up" })).toContainText("Priya");
  await expect(page.getByRole("region", { name: "Coming up" })).toContainText("Client");
  await shot(page, "p1", { fullPage: true });
});

test("An enquiry's notes, fee and to-dos are still there after a reload", async ({ person }) => {
  const page = await weddingsPage(await person("planner"));
  await enquiry(page, "Nia and Owen", async (panel) => {
    await panel.getByLabel("How to reach them").fill("nia@example.test");
    await panel.getByLabel("Your notes").fill("Wants a barn");
    await panel.getByLabel("Deposit (£)").fill("350.50");
    await panel.getByLabel(/New to-do/).fill("- Call barn\n- Send brochure");
    // Saved without pressing "Add to-do": the box must not be lost.
  });
  await page.reload();
  const panel = await record(page, "Nia and Owen");
  await expect(panel.getByLabel("Your notes")).toHaveValue("Wants a barn");
  await expect(panel.getByLabel("Deposit (£)")).toHaveValue("350.5");
  await expect(panel.getByLabel("Call barn")).toBeVisible();
  await expect(panel.getByLabel("Send brochure")).toBeVisible();
  await shot(page, "p2", { fullPage: true });
});

test("The planner's notes and fee are seen by the planner only, not the couple or the planner's assistant", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner);
  const assistant = await person("assistant");
  const invite = await planner.call("POST", "/api/accounts/invite", { weddingId: us.weddingId, role: "assistant" });
  await assistant.call("POST", `/api/accounts/invite/${invite.token}`);
  const page = await weddingsPage(planner);
  await page.getByRole("button", { name: "Client record" }).click();
  await page.getByRole("dialog").getByLabel("Your notes").fill("Secret: mother is difficult");
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  for (const other of [us, assistant]) {
    const theirs = await other.context.newPage();
    await theirs.goto("/weddings");
    await expect(theirs.getByRole("heading", { name: "Your weddings" })).toBeVisible();
    await expect(theirs.getByRole("button", { name: "New enquiry" })).toBeEnabled();
    await expect(theirs.getByRole("button", { name: "Client record" })).toHaveCount(0);
    expect(JSON.stringify(await other.call("GET", "/api/planner/clients"))).not.toContain("Secret");
    if (other === assistant) await shot(theirs, "p3", { fullPage: true });
  }
});

test("A fee or to-do falling due in the next fortnight shows under Needs you now and opens that client", async ({ person }) => {
  const page = await weddingsPage(await person("planner"));
  await enquiry(page, "Lena and Max", async (panel) => {
    await panel.getByLabel("Deposit (£)").fill("200");
    await panel.getByLabel("Deposit due").fill(day(3));
    await panel.getByLabel(/New to-do/).fill("Book tasting");
    await panel.getByLabel("By (optional)").fill(day(-2));
  });
  const now = page.getByRole("region", { name: "Needs you now" });
  await expect(now).toContainText("Your deposit of £200");
  await expect(now).toContainText("Book tasting, was due");
  await shot(page, "p4", { fullPage: true });
  await now.getByRole("button", { name: "Client record" }).first().click();
  await expect(page.getByRole("dialog").getByLabel("Names")).toHaveValue("Lena and Max");
});

test("Two clients on the same date are pointed out", async ({ person }) => {
  const page = await weddingsPage(await person("planner"));
  await startClient(page, "Priya", "Tom", day(100));
  await listed(page, "Priya");
  await expect(page.getByRole("button", { name: "New enquiry" })).toBeEnabled();
  await enquiry(page, "Ada and Ben", async (panel) => panel.getByLabel("Date they have in mind").fill(day(100)));
  await expect(page.getByRole("list", { name: "Same date" })).toContainText(/Priya.*and Ada and Ben are both on/);
  await shot(page, "p5", { fullPage: true });
});

test("Turning an enquiry into a wedding keeps the names, date, notes and fee", async ({ person }) => {
  const page = await weddingsPage(await person("planner"));
  await enquiry(page, "Ada and Ben", async (panel) => {
    await panel.getByLabel("Date they have in mind").fill(day(150));
    await panel.getByLabel("Your notes").fill("Loves dahlias");
    await panel.getByLabel("Balance (£)").fill("900");
  });
  const panel = await record(page, "Ada and Ben");
  await panel.getByRole("button", { name: "Start their wedding" }).click();
  await expect(page.getByLabel("One of the couple")).toHaveValue("Ada");
  await expect(page.getByLabel("The other")).toHaveValue("Ben");
  await expect(page.getByLabel("The date, if you have one")).toHaveValue(day(150));
  await page.getByRole("button", { name: "Open their wedding" }).click();
  await page.getByRole("button", { name: "Not now" }).click({ timeout: 8000 }).catch(() => {});
  await page.waitForURL((u) => u.pathname === "/");
  await page.goto("/weddings");
  await page.getByRole("button", { name: "Client record" }).click();
  await expect(page.getByRole("dialog").getByLabel("Your notes")).toHaveValue("Loves dahlias");
  await expect(page.getByRole("dialog").getByLabel("Balance (£)")).toHaveValue("900");
  await expect(page.getByRole("region", { name: "Enquiries and others" })).toHaveCount(0);
  await shot(page, "p6", { fullPage: true });
});

async function invitedCouple(planner: Person, person: (role: string) => Promise<Person>) {
  const page = await weddingsPage(planner);
  await startClient(page, "Priya", "Tom");
  await planner.context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await setUp(page);
  await page.getByRole("button", { name: "Make a link to copy" }).click();
  await page.getByRole("button", { name: "Copy invite" }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const them = await person("client");
  const theirs = await them.context.newPage();
  await theirs.goto(link);
  await theirs.getByRole("button", { name: "Join this wedding" }).click();
  await theirs.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });
  return { page, theirs, them };
}

async function addGuest(page: Page, first: string) {
  await page.getByRole("button", { name: "Add guest" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First name").fill(first);
  await dialog.getByRole("button", { name: /^Add/ }).last().click();
}

test("The couple join from the planner's link and both work in the same guest list", async ({ person }) => {
  const { page, theirs } = await invitedCouple(await person("planner"), person);
  await page.goto("/guests");
  await theirs.goto("/guests");
  await expect(page.getByRole("button", { name: "Add guest" }).first()).toBeVisible();
  await expect(theirs.getByRole("button", { name: "Add guest" }).first()).toBeVisible();
  await addGuest(page, "Plannerguest");
  await expect(theirs.getByRole("main").getByText("Plannerguest").first()).toBeVisible({ timeout: 30_000 });
  await addGuest(theirs, "Coupleguest");
  await expect(page.getByRole("main").getByText("Coupleguest").first()).toBeVisible({ timeout: 30_000 });
  await shot(theirs, "p7", { fullPage: true });
});

test("The couple can see who has access and remove the planner, who then loses the wedding", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner);
  const theirs = await planner.context.newPage();
  await theirs.goto(`/open/${us.weddingId}?next=/guests`);
  await expect(theirs.getByRole("button", { name: "Add guest" }).first()).toBeVisible({ timeout: 30_000 });
  const page = await us.context.newPage();
  await page.goto(`/open/${us.weddingId}?next=${encodeURIComponent("/settings?tab=account")}`);
  const row = page.getByRole("listitem").filter({ hasText: `${planner.email} · Planner` });
  await expect(row).toContainText("Planner");
  await row.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove, keep links" }).click();
  await expect(page.getByText(`${planner.email} no longer has access.`)).toBeVisible();
  await shot(page, "p8", { fullPage: true });
  await expect(planner.call("GET", `/api/documents?wedding=${us.weddingId}`)).rejects.toThrow(/40[134]/);
  // The page they had open leaves the wedding by itself.
  await theirs.waitForURL((u) => u.pathname === "/weddings", { timeout: 30_000 });
  await expect(theirs.getByText("None yet.")).toBeVisible();
});

test("An assistant can open and edit the planner's wedding but can invite nobody", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner);
  const boss = await planner.context.newPage();
  await boss.goto(`/open/${us.weddingId}?next=${encodeURIComponent("/settings?tab=account")}`);
  await boss.getByRole("radio", { name: "Your assistant" }).check();
  await planner.context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await boss.getByRole("button", { name: "Copy an invite link" }).click();
  await expect.poll(() => boss.evaluate(() => navigator.clipboard.readText())).toContain("/invite/");
  const assistant = await person("assistant");
  const page = await assistant.context.newPage();
  await page.goto(await boss.evaluate(() => navigator.clipboard.readText()));
  await page.getByRole("button", { name: "Join this wedding" }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 30_000 });
  await page.goto("/guests");
  await expect(page.getByRole("button", { name: "Add guest" }).first()).toBeVisible();
  await addGuest(page, "Assistantguest");
  await expect.poll(async () => JSON.stringify(await planner.call("GET", `/api/documents?wedding=${us.weddingId}`)).includes("Assistantguest"), { message: "assistant's guest saved to the account" }).toBe(true);
  await boss.goto("/guests");
  await expect(boss.getByRole("main").getByText("Assistantguest").first()).toBeVisible({ timeout: 30_000 });
  await page.goto("/settings?tab=account");
  await expect(page.getByRole("listitem").filter({ hasText: `${planner.email} · Planner` })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy an invite link" })).toHaveCount(0);
  await shot(page, "p9", { fullPage: true });
});

async function quote(planner: Person) {
  const page = await brand(planner);
  await enquiry(page, "Ada and Ben", async (panel) => panel.getByLabel("How to reach them").fill("ada@example.test"));
  const panel = await record(page, "Ada and Ben");
  await panel.getByRole("button", { name: "New quote" }).click();
  await page.waitForURL(/\/weddings\/bill\//);
  await page.getByLabel("Line 1").fill("Full planning");
  await page.getByLabel("Amount (£)").first().fill("1500");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await page.getByRole("button", { name: "Make a link for them to accept" }).click();
  const link = await page.getByRole("region", { name: "Accepting online" }).getByRole("link").getAttribute("href");
  return { page, link: link! };
}

test("A client accepts a quote on their phone by typing their name, and the planner sees it", async ({ person, anyone }) => {
  const { page, link } = await quote(await person("planner"));
  const phone = await (await anyone()).newPage();
  await phone.setViewportSize({ width: 360, height: 740 });
  await phone.goto(link);
  await expect(phone.getByText("£1,500.00").first()).toBeVisible();
  await expect(phone.getByText("Fern & Field Weddings")).toBeVisible();
  await phone.getByLabel("Type your name to accept").fill("Ada Lovelace");
  await phone.getByRole("button", { name: "Accept quote" }).click();
  await expect(phone.getByText(/Accepted by Ada Lovelace/)).toBeVisible();
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await shot(phone, "p10", { fullPage: true });
  await page.reload();
  await expect(page.getByRole("region", { name: "Accepting online" })).toContainText("Accepted by Ada Lovelace");
});

test("A client cannot accept a quote the planner changed while they were reading it", async ({ person, anyone }) => {
  const { page, link } = await quote(await person("planner"));
  const them = await (await anyone()).newPage();
  await them.goto(link);
  await them.getByLabel("Type your name to accept").fill("Ada Lovelace");
  await page.getByLabel("Amount (£)").first().fill("2500");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await them.getByRole("button", { name: "Accept quote" }).click();
  await expect(them.getByText(/This quote has changed/)).toBeVisible();
  await shot(them, "p11", { fullPage: true });
  await them.reload();
  await expect(them.getByText("£2,500.00").first()).toBeVisible();
  await expect(them.getByText(/Accepted by/)).toHaveCount(0);
});

test("After a yes, the client's link and the invoice made from it keep the accepted figures", async ({ person, anyone }) => {
  const { page, link } = await quote(await person("planner"));
  const them = await (await anyone()).newPage();
  await them.goto(link);
  await them.getByLabel("Type your name to accept").fill("Ada Lovelace");
  await them.getByRole("button", { name: "Accept quote" }).click();
  await expect(them.getByText(/Accepted by/)).toBeVisible();
  await page.reload();
  await page.getByLabel("Amount (£)").first().fill("9999");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await them.reload();
  await expect(them.getByText("£1,500.00").first()).toBeVisible();
  await page.getByRole("button", { name: "Make an invoice from this quote" }).click();
  await expect(page.getByRole("heading", { name: /^Invoice/ }).first()).toBeVisible();
  await expect(page.getByLabel("Amount (£)").first()).toHaveValue("1500");
  await shot(page, "p12", { fullPage: true });
});

test("Couples enquire on the planner's own public page and it lands in the planner's list", async ({ person, anyone }) => {
  const planner = await person("planner");
  const page = await brand(planner);
  const slug = `fern-${Date.now()}`;
  await page.waitForLoadState("networkidle");
  const loaded = page.waitForResponse((r) => r.url().endsWith("/api/planner/page") && r.request().method() === "GET");
  // Your settings is still open from setting the name and logo.
  await page.getByRole("button", { name: "Your page" }).click();
  await loaded;
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Page address (after /p/)").fill(slug);
  await dialog.getByLabel("About you").fill("Calm weddings in Kent");
  await dialog.getByLabel("Show my page to the public").check();
  await dialog.getByRole("button", { name: "Save page" }).click();
  await expect(dialog.getByRole("button", { name: "Saved" })).toBeVisible();
  const phone = await (await anyone()).newPage();
  await phone.setViewportSize({ width: 360, height: 740 });
  await phone.goto(`/p/${slug}`);
  await expect(phone.getByRole("heading", { name: "Fern & Field Weddings" })).toBeVisible();
  await phone.getByLabel("Your names").fill("Cleo and Dan");
  await phone.getByRole("textbox", { name: "Your date" }).fill(day(300));
  await phone.getByLabel("Email or phone").fill("cleo@example.test");
  await phone.getByLabel("Anything else").fill("We would love a calm autumn day. ".repeat(55));
  await phone.getByRole("button", { name: "Send my enquiry" }).click();
  await expect(phone.getByRole("status")).toContainText("Sent.");
  await page.reload();
  const fresh = page.getByRole("region", { name: "New from your page" });
  await expect(fresh).toContainText("Cleo and Dan");
  await expect(fresh).toContainText("you are free");
  await shot(page, "p13", { fullPage: true });
  await fresh.getByRole("button", { name: "Add to your list" }).click();
  await expect(fresh).toBeHidden();
  await page.reload();
  const panel = await record(page, "Cleo and Dan");
  await expect(panel.getByLabel("How to reach them")).toHaveValue("cleo@example.test");
});

test("A client's contract stays private until the planner shares it, then the couple can open it", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner);
  const page = await weddingsPage(planner);
  await page.getByRole("button", { name: "Client record" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Client record" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel(/Add a file/).setInputFiles({ name: "contract.txt", mimeType: "text/plain", buffer: Buffer.from("terms") });
  await expect(panel.getByRole("link", { name: "contract.txt" })).toBeVisible();
  const theirs = await us.context.newPage();
  await theirs.goto(`/open/${us.weddingId}`);
  const shared = theirs.getByRole("region", { name: "Shared files" });
  await setUp(theirs);
  await expect(shared).toContainText("Nothing yet");
  await panel.getByRole("button", { name: /Share.*with the couple/ }).click();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await expect(panel.getByRole("link", { name: "contract.txt" })).toBeHidden();
  await theirs.reload();
  await setUp(theirs);
  const link = shared.getByRole("link", { name: "contract.txt" });
  await expect(link).toBeVisible();
  expect(await (await theirs.request.get((await link.getAttribute("href"))!)).text()).toBe("terms");
  await shot(theirs, "p14", { fullPage: true });
});

test("This week's update email is addressed to the couple and lists what is done, coming up and needed from them", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner);
  const page = await weddingsPage(planner);
  await page.getByRole("button", { name: "Client record" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel(/New to-do/).fill("Confirm florist");
  await panel.getByLabel("By (optional)").fill(day(5));
  await panel.getByRole("button", { name: "Add to-do" }).click();
  await panel.getByLabel(/New to-do/).fill("Choose the cake");
  await panel.getByLabel("For the couple to do").check();
  await panel.getByRole("button", { name: "Add to-do" }).click();
  const href = decodeURIComponent((await panel.getByRole("link", { name: "Email this week’s update" }).getAttribute("href"))!);
  await shot(page, "p15", { fullPage: true });
  expect(href).toContain("Confirm florist");
  expect(href).toMatch(/What I need from you:\r\n- Choose the cake/);
  // The couple are on the wedding with an email address, and "Email the couple" finds it.
  expect(href.split("?")[0]).toContain(us.email);
});

test("After the wedding the planner can send a thank-you that asks for a review", async ({ person }) => {
  const page = await weddingsPage(await person("planner"));
  await enquiry(page, "Past and Couple", async (panel) => {
    await panel.getByLabel("Date they have in mind").fill(day(-20));
    await panel.getByLabel("How to reach them").fill("past@example.test");
    await panel.getByLabel("Stage").selectOption("booked");
  });
  const panel = await record(page, "Past and Couple");
  const href = decodeURIComponent((await panel.getByRole("link", { name: "Email a thank-you" }).getAttribute("href"))!);
  expect(href).toContain("mailto:past@example.test");
  expect(href).toContain("review");
  await shot(page, "p16", { fullPage: true });
});

test("A client tidied away leaves the lists and stays findable under Tidied away", async ({ person }) => {
  const page = await weddingsPage(await person("planner"));
  await startClient(page, "Priya", "Tom", day(-10));
  await listed(page, "Priya");
  await page.getByRole("button", { name: "Client record" }).click();
  await page.getByRole("dialog").getByLabel("Tidied away: off my lists").check();
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.reload();
  await expect(page.getByText("Tidied away (1)")).toBeVisible();
  await expect(page.getByRole("region", { name: "Done" })).toHaveCount(0);
  await page.getByText("Tidied away (1)").click();
  await expect(page.getByRole("region", { name: "Tidied away" })).toContainText("Priya");
  await shot(page, "p17", { fullPage: true });
});

test("Usual jobs written once are added to a client's to-dos, dated from their wedding day", async ({ person }) => {
  const page = await weddingsPage(await person("planner"));
  await page.getByText("Your settings").click();
  await page.getByRole("button", { name: "Your usual jobs" }).click();
  const jobs = page.getByRole("dialog");
  await jobs.getByRole("button", { name: /Add/ }).first().click();
  await jobs.getByRole("textbox").first().fill("Order flowers");
  await jobs.getByRole("spinbutton").first().fill("4");
  await jobs.getByRole("button", { name: /^Save/ }).click();
  await expect(jobs).toBeHidden();
  await page.reload();
  await enquiry(page, "Ada and Ben", async (panel) => panel.getByLabel("Date they have in mind").fill("2027-06-30"));
  const panel = await record(page, "Ada and Ben");
  await panel.getByRole("button", { name: "Add your usual jobs" }).click();
  await expect(panel.getByLabel("Order flowers (by 2027-06-02)")).toBeVisible();
  await shot(page, "p18", { fullPage: true });
});

test("The planner's calendar link carries their wedding dates and stops working when stopped", async ({ person, anyone }) => {
  const page = await weddingsPage(await person("planner"));
  await enquiry(page, "Ada and Ben", async (panel) => panel.getByLabel("Date they have in mind").fill("2027-06-30"));
  await page.getByRole("button", { name: "Add your dates to your calendar" }).click();
  await page.getByRole("button", { name: "Make my calendar link" }).click();
  const url = await page.getByText(/\/api\/calendar\//).innerText();
  const calendar = await (await anyone()).newPage();
  const feed = await calendar.request.get(url);
  expect(await feed.text()).toContain("20270630");
  expect(await feed.text()).toContain("Ada and Ben");
  await shot(page, "p19", { fullPage: true });
  await page.getByRole("button", { name: "Stop this link" }).click();
  await expect(page.getByRole("button", { name: "Make my calendar link" })).toBeVisible();
  expect((await calendar.request.get(url)).status()).toBe(404);
});

test("A room kept from one client's wedding can be put into another's", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner);
  const page = await planner.context.newPage();
  await page.goto(`/open/${us.weddingId}?next=/library`);
  await page.getByLabel("Name for this room plan").or(page.getByLabel(/Name for this room/)).first().fill("Barn room");
  await page.getByRole("listitem").filter({ has: page.getByLabel(/Name for this room/) }).getByRole("button", { name: "Keep" }).click();
  await expect(page.getByText("Kept “Barn room”.")).toBeVisible();
  await page.goto("/weddings");
  await expect(page.getByRole("button", { name: "New enquiry" })).toBeEnabled();
  await startClient(page, "Priya", "Tom");
  await page.goto("/library");
  await page.getByRole("listitem").filter({ hasText: "Barn room" }).getByRole("button", { name: "Use in this wedding" }).click();
  // A slow phone, reloaded at once: the page went before the save had read the wedding, and most rooms were lost.
  const browser = await planner.context.newCDPSession(page);
  await browser.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.getByRole("button", { name: "Use it" }).click();
  await expect(page.getByText("is in this wedding now")).toBeVisible();
  await page.reload();
  await browser.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await expect(page.getByLabel(/Name for this room/)).toBeVisible();
  await shot(page, "p20", { fullPage: true });
});

test("A supplier saved from one wedding can be rated and given a price list, and is still there next time", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner);
  const page = await planner.context.newPage();
  await page.goto(`/open/${us.weddingId}?next=/delegation`);
  await page.getByRole("button", { name: /Save this wedding’s suppliers/ }).click();
  await expect(page.getByRole("button", { name: /from your address book/ }).first()).toBeAttached();
  await page.goto("/weddings");
  await page.getByText("Your settings").click();
  await page.getByRole("button", { name: "Your suppliers" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: /^Supplier/ }).selectOption({ label: "Ivy & Vane" });
  await dialog.getByLabel("Your rating").selectOption("4");
  await dialog.getByLabel("Your notes").fill("Lovely peonies");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  await dialog.getByLabel(/Add a file/).setInputFiles({ name: "prices.txt", mimeType: "text/plain", buffer: Buffer.from("roses") });
  await expect(dialog.getByRole("link", { name: "prices.txt" })).toBeVisible();
  await page.reload();
  await page.getByText("Your settings").click();
  await page.getByRole("button", { name: "Your suppliers" }).click();
  await dialog.getByRole("combobox", { name: /^Supplier/ }).selectOption({ label: "Ivy & Vane ★★★★☆" });
  await expect(dialog.getByLabel("Your notes")).toHaveValue("Lovely peonies");
  await expect(dialog.getByRole("link", { name: "prices.txt" })).toBeVisible();
  await shot(page, "p21", { fullPage: true });
});

test("The planner asks a question with priced choices and sees the couple's pick", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner);
  const page = await planner.context.newPage();
  await page.goto(`/open/${us.weddingId}`);
  await page.getByRole("button", { name: "New question" }).click();
  await page.getByRole("textbox", { name: "New question" }).fill("Which band?");
  await page.getByLabel("Choice 1").fill("Trio");
  await page.getByLabel("Price 1 (£)").fill("800");
  await page.getByLabel("Choice 2").fill("Full band");
  await page.getByLabel("Price 2 (£)").fill("2200");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Waiting for their answer.")).toBeVisible();
  const theirs = await us.context.newPage();
  await theirs.setViewportSize({ width: 360, height: 740 });
  await theirs.goto(`/open/${us.weddingId}`);
  await theirs.getByRole("button", { name: "Full band · £2,200" }).click();
  await expect(theirs.getByRole("button", { name: /Full band.*chosen/ })).toBeVisible();
  await page.reload();
  const asked = page.getByRole("region", { name: "Ask the couple" });
  await expect(asked.getByText("Full band", { exact: true })).toBeVisible();
  await asked.getByRole("button", { name: "Add to the budget" }).click();
  await expect(asked.getByText("In the budget.")).toBeVisible();
  await shot(page, "p22", { fullPage: true });
});

test("Place cards print with each guest's table already filled in", async ({ couple, person }) => {
  const us = await couple();
  const planner = await person("planner");
  await join(us, planner);
  const page = await planner.context.newPage();
  await page.goto(`/open/${us.weddingId}?next=/stationery`);
  const sheet = page.getByRole("main");
  await expect(sheet).toContainText(/Alex Morgan\s*Top table/, { timeout: 40_000 });
  await expect(sheet).toContainText(/Alexander Dubois\s*Table 10/);
  await page.screenshot({ path: proofPath("p23") });
});

test("A long link in a couple's enquiry does not stretch the planner's weddings page off a phone screen", async ({ person, anyone }) => {
  const planner = await person("planner");
  const page = await brand(planner);
  const slug = `long-${crypto.randomUUID().slice(0, 8)}`;
  const { account } = await planner.call("GET", "/api/planner/page");
  await planner.call("PUT", "/api/planner/page", { account, slug, published: true, page: { about: "Hello", offers: [], reviews: [] } });
  const couple = await (await anyone()).newPage();
  await couple.goto(`/p/${slug}`);
  await couple.getByLabel("Your names").fill("Cleo and Dan");
  await couple.getByLabel("Email or phone").fill("cleo@example.test");
  await couple.getByLabel("Anything else").fill(`Our ideas: https://pins.example.test/board/${"rustic-barn-dahlias-".repeat(8)}`.replace(/-/g, "_"));
  await couple.getByRole("button", { name: "Send my enquiry" }).click();
  await expect(couple.getByRole("status")).toContainText("Sent.");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.reload();
  await expect(page.getByRole("region", { name: "New from your page" })).toContainText("Cleo and Dan");
  await page.screenshot({ path: proofPath("p25") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("What a planner types into their public page is not wiped while the page is still loading", async ({ person }) => {
  const page = await weddingsPage(await person("planner"));
  await page.waitForLoadState("networkidle");
  // A slow connection: the read of the kept page arrives only after they have typed.
  let arrive = () => {};
  const typed = new Promise<void>((done) => (arrive = done));
  await page.route("**/api/planner/page", async (route) => {
    await typed;
    await route.continue();
  });
  await page.getByText("Your settings").click();
  await page.getByRole("button", { name: "Your page" }).click();
  const about = page.getByRole("dialog").getByLabel("About you");
  const loaded = page.waitForResponse("**/api/planner/page");
  // Either they cannot type yet, or what they typed is kept.
  const early = await about.fill("Calm weddings in Kent", { timeout: 1000 }).then(() => true, () => false);
  arrive();
  await loaded;
  if (!early) await about.fill("Calm weddings in Kent");
  await page.waitForTimeout(500);
  await page.screenshot({ path: proofPath("p26") });
  await expect(about).toHaveValue("Calm weddings in Kent", { timeout: 1000 });
});

test("With two clients' weddings open in two tabs, neither takes the other's guests and the last one typed is kept", async ({ person }) => {
  const planner = await person("planner");
  const first = await weddingsPage(planner);
  await startClient(first, "Priya", "Tom");
  await listed(first, "Priya");
  await startClient(first, "Ada", "Ben", day(300));
  await listed(first, "Ada");
  const { weddings } = (await planner.call("GET", "/api/accounts/weddings")) as { weddings: { weddingId: string }[] };
  const guests = async (page: Page, id: string) => {
    await page.goto(`/open/${id}?next=/guests`);
    await expect(page.getByRole("button", { name: "Add guest" }).first()).toBeVisible();
  };
  const [one, two] = weddings.map((wedding) => wedding.weddingId) as [string, string];

  await guests(first, one);
  await addGuest(first, "Onlyone");
  const second = await planner.context.newPage();
  await guests(second, two);
  await addGuest(second, "Onlytwo");

  // The first tab goes to the wedding opened last, by itself.
  await expect(first.getByRole("main").getByText("Onlytwo").first()).toBeVisible({ timeout: 30_000 });
  await expect(first.getByRole("main").getByText("Onlyone")).toHaveCount(0);
  await guests(second, one);
  await expect(second.getByRole("main").getByText("Onlyone").first()).toBeVisible();
  await expect(second.getByRole("main").getByText("Onlytwo")).toHaveCount(0);
});
