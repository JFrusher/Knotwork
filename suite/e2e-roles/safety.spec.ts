import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { BrowserContext, Locator, Page } from "@playwright/test";
import { shot, expect, test, type Couple, type Person } from "./people";

/*
 * Security and lost data. One test per promise; the title is the promise.
 * All names, addresses and numbers are made up.
 */

const local = () => JSON.parse(readFileSync(join(__dirname, "../.roles/env.json"), "utf8"));

/** The database, with this person's own token: what they could do with no app in the way. */
async function db(person?: Person) {
  const { url, anonKey } = local();
  const client = createClient(url, anonKey, { auth: { persistSession: false } });
  if (!person) return { client, id: "" };
  const { data, error } = await client.auth.signInWithPassword({ email: person.email, password: "roles-local-only" });
  if (error) throw error;
  return { client, id: data.user.id };
}

const stored = async (who: Person, wedding: string) =>
  (await who.call("GET", `/api/documents?wedding=${wedding}`)) as { document: any; version: number };

async function change(who: Person, wedding: string, edit: (document: any) => void) {
  const now = await stored(who, wedding);
  edit(now.document);
  await who.call("PUT", `/api/documents?wedding=${wedding}`, { document: now.document, expectedVersion: now.version });
}

const nameOf = (g: any) => `${g.firstName} ${g.lastName}`.trim();
const guestsOf = (document: any): any[] => Object.values(document.guests);

async function join_(us: Couple, who: Person, role: "planner" | "partner" | "assistant", inviter: Person = us) {
  const invite = await inviter.call("POST", "/api/accounts/invite", { weddingId: us.weddingId, role });
  await who.call("POST", `/api/accounts/invite/${invite.token}`);
}

async function open(context: BrowserContext, path: string) {
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

const synced = (page: Page) => expect(page.getByText("Saved on this device and to your account.").first()).toBeAttached({ timeout: 20_000 });

async function guestsPage(context: BrowserContext) {
  const page = await open(context, "/guests");
  await synced(page);
  return page;
}

const edit = (page: Page, name: string) => page.getByRole("button", { name: `Edit ${name}`, exact: true }).first();

/** A guest's line in the list, which shows what they eat. */
const food = (page: Page, name: string) => page.getByRole("row").filter({ has: edit(page, name) });

async function setFood(page: Page, name: string, value: string) {
  await edit(page, name).click();
  const field = page.getByRole("textbox", { name: `What ${name} eats` });
  await field.fill(value);
  await field.press("Tab");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function addGuest(page: Page, first: string, last: string) {
  await page.getByRole("button", { name: "Add guest" }).click();
  await page.getByLabel("First name").fill(first);
  await page.getByLabel("Last name").fill(last);
  await page.getByRole("button", { name: "Add and next" }).click();
  await expect(page.getByText(`Added ${first} ${last}.`)).toBeVisible();
}

/** Keeps everything the page unseals, so a link's whole contents can be read, not only what is drawn. */
async function capture(context: BrowserContext) {
  await context.addInitScript(() => {
    const real = crypto.subtle.decrypt.bind(crypto.subtle);
    (window as any).__opened = [];
    crypto.subtle.decrypt = async (...args: Parameters<typeof real>) => {
      const out = await real(...args);
      (window as any).__opened.push(new TextDecoder().decode(out));
      return out;
    };
  });
}
const opened = async (page: Page) => {
  await expect.poll(() => page.evaluate(() => (window as any).__opened.length), { timeout: 20_000 }).toBeGreaterThan(0);
  return page.evaluate(() => (window as any).__opened.join("\n") as string);
};

/** Made-up private details on the example wedding, to look for where they should not be. */
async function plant(us: Couple) {
  await change(us, us.weddingId, (d) => {
    const all = guestsOf(d);
    all.forEach((g, i) => {
      g.email = `zzmail${i}@example.test`;
      g.notes = `ZZNOTE${i}`;
      if (g.dietary) {
        g.dietary = `ZZDIET-${i}`;
        g.dietaryRaw = `ZZDIET-${i}`;
      }
    });
    const gone = all.find((g) => g.assignedTableId)!;
    Object.assign(gone, { firstName: "Zzdeclined", lastName: "Person", rsvpStatus: "declined" });
    // In no job, group or photograph: a name only the guest list has.
    d.guests["g-zz"] = { id: "g-zz", firstName: "Zzcoming", lastName: "Zzguest", rsvpStatus: "confirmed" };
    const other = d.crew.teams.find((t: any) => t.name === "Smith & Doyle Catering");
    Object.assign(other, { phone: "07700 900999", email: "zzcaterer@example.test", notes: "ZZTEAMNOTE" });
  });
}

async function guestLink(context: BrowserContext) {
  const page = await open(context, "/settings?tab=links");
  await synced(page);
  await page.getByRole("button", { name: "Publish a link" }).click();
  const field = page.locator("#guest-link input[readonly]");
  await expect(field).toHaveValue(/\/seat\/.+#/);
  return { page, url: await field.inputValue() };
}

/* ---------------------------------------------------------------- access */

test("A stranger cannot see or change your wedding", async ({ couple, person }) => {
  const us = await couple();
  const stranger = await person("stranger");
  const { id: planner } = await db((await plannerOn(us, person)).planner);
  const { url } = await guestLink(us.context);
  const w = us.weddingId;
  const before = await stored(us, w);

  for (const path of ["documents", "documents/history", "documents/export", "share", "suppliers", "helpers", "rsvp", "rsvp/answers", "site", "signoff", "questions"]) {
    const reply = await stranger.context.request.get(`/api/${path}?wedding=${w}`);
    expect(await reply.text(), `GET /api/${path}`).not.toContain(guestsOf(before.document)[5].lastName);
    if (reply.ok()) console.log("stranger got 200:", path, (await reply.text()).slice(0, 200));
  }
  const put = await stranger.context.request.put(`/api/documents?wedding=${w}`, { data: { document: {}, expectedVersion: before.version } });
  expect(put.status()).toBeGreaterThanOrEqual(400);

  for (const who of [await db(stranger), await db()]) {
    for (const table of ["account_weddings", "wedding_members", "wedding_documents", "wedding_document_history", "invites", "wedding_shares", "supplier_links", "helper_links", "helper_ticks", "rsvp_links", "rsvp_responses", "site_links", "wedding_signoffs", "wedding_questions"]) {
      const { data } = await who.client.from(table).select("*").limit(5000);
      expect((data ?? []).filter((r: any) => r.wedding_id === w || r.id === w), table).toEqual([]);
    }
    const calls: Array<[string, Record<string, unknown>]> = [
      ["save_wedding_document", { p_wedding_id: w, p_document: {}, p_expected_version: before.version }],
      ["save_wedding_document_as", { p_user_id: who.id || w, p_wedding_id: w, p_document: {}, p_expected_version: before.version }],
      ["create_invite", { p_wedding_id: w, p_invited_email: "x@example.test", p_role: "partner" }],
      ["remove_member", { p_wedding_id: w, p_user_id: planner }],
      ["wedding_people", { p_wedding_id: w }],
      ["take_down_share", { p_wedding_id: w }],
      ["publish_share", { p_wedding_id: w, p_share_key: new URL(url).hash.slice("#k=".length), p_show_plan: false, p_ciphertext: "YQ==", p_iv: "YQ==", p_fingerprint: "x" }],
      ["wedding_brand", { p_wedding_id: w }],
      ["signoff_names", { p_wedding_id: w }],
    ];
    for (const [fn, args] of calls) {
      const { data, error } = await who.client.rpc(fn, args);
      expect(error?.code, `${fn} exists with these arguments`).not.toBe("PGRST202");
      // These answer nothing when they work, or would for a wrong key, so only a refusal will do.
      if (fn === "remove_member" || fn === "publish_share") expect(error?.code, fn).toMatch(/^(42501|P0002)$/);
      expect(error !== null || data === null || (Array.isArray(data) && data.length === 0), `${fn} answered ${JSON.stringify(data)}`).toBe(true);
    }
    for (const bucket of ["wedding-assets", "wedding-files"]) {
      expect((await who.client.storage.from(bucket).upload(`${w}/zz.txt`, "zz")).error, bucket).not.toBeNull();
    }
  }
  expect(await stored(us, w)).toEqual(before);
  const link = await us.call("GET", `/api/share?wedding=${w}`);
  expect(link.link).not.toBeNull();
  const page = await open(stranger.context, `/open/${w}`);
  await page.waitForTimeout(4000);
  await expect(page.locator("body")).not.toContainText("Alex & Sam");
  await shot(page, "a1");
});

test("An invite link lets one person in, once", async ({ couple, person }) => {
  const us = await couple();
  const settings = await open(us.context, "/settings?tab=account");
  await synced(settings);
  await settings.getByRole("radio", { name: "Your planner" }).check();
  await settings.getByRole("button", { name: "Copy an invite link" }).click();
  const url = (await settings.getByText(/it works once, for 14 days/).first().innerText()).match(/http\S+/)![0];
  const [first, second] = [await person("planner"), await person("gatecrasher")];
  const accept = async (who: Person) => {
    const page = await open(who.context, url);
    const go = page.getByRole("button", { name: /accept|join/i });
    await go.click({ timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(3000);
    return page;
  };
  await accept(first);
  const late = await accept(second);
  await shot(late, "a2");
  expect((await first.call("GET", "/api/accounts/weddings")).weddings.map((w: any) => w.weddingId)).toContain(us.weddingId);
  expect((await second.call("GET", "/api/accounts/weddings")).weddings.map((w: any) => w.weddingId)).not.toContain(us.weddingId);
});

async function removePlanner(us: Couple, planner: Person, how = "Remove and make new links") {
  const page = await open(us.context, "/settings?tab=account");
  await synced(page);
  await page.getByRole("listitem").filter({ hasText: planner.email }).getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: how }).click();
  await expect(page.getByText(`${planner.email} no longer has access.`)).toBeVisible();
  return page;
}

async function plannerOn(us: Couple, person: (r: string) => Promise<Person>) {
  const planner = await person("planner");
  await join_(us, planner, "planner");
  const page = await open(planner.context, `/open/${us.weddingId}`);
  await page.waitForURL((url) => !url.pathname.startsWith("/open"));
  await page.goto("/guests");
  await synced(page);
  return { planner, page };
}

test("A planner you remove can no longer change your wedding or see new changes", async ({ couple, person }) => {
  const us = await couple();
  const { planner, page } = await plannerOn(us, person);
  const victim = nameOf(guestsOf((await stored(us, us.weddingId)).document)[3]);
  // Their page is offline while they are removed, so it still has the wedding to change.
  await planner.context.setOffline(true);
  await removePlanner(us, planner);
  await setFood(page, victim, "ZZ-FROM-REMOVED-PLANNER");
  await planner.context.setOffline(false);
  await change(us, us.weddingId, (d) => (guestsOf(d)[4].firstName = "Zzafterremoval"));
  await page.waitForTimeout(8000);
  await shot(page, "a3");
  const now = await stored(us, us.weddingId);
  expect(JSON.stringify(now.document)).not.toContain("ZZ-FROM-REMOVED-PLANNER");
  await expect(page.locator("body")).not.toContainText("Zzafterremoval");
  expect((await planner.context.request.get(`/api/documents?wedding=${us.weddingId}`)).status()).toBe(404);
  expect((await planner.context.request.get(`/api/documents/history?wedding=${us.weddingId}`)).status()).toBe(404);
  expect((await (await db(planner)).client.from("wedding_documents").select("*")).data).toEqual([]);
});

test("A planner you remove loses your guest list on their device too", async ({ couple, person }) => {
  const us = await couple();
  const { planner, page } = await plannerOn(us, person);
  const victim = nameOf(guestsOf((await stored(us, us.weddingId)).document)[3]);
  await expect(food(page, victim)).toBeVisible();
  await removePlanner(us, planner);
  // Their page leaves the wedding by itself: a reload before it has would collide with that.
  await page.waitForURL((url) => url.pathname === "/weddings");
  await page.reload();
  await page.waitForTimeout(8000);
  await shot(page, "a4");
  await expect(food(page, victim)).toHaveCount(0);
});

test("A planner you remove stops seeing who is on your wedding and which page you are on", async ({ couple, person }) => {
  const us = await couple();
  const { planner, page } = await plannerOn(us, person);
  const settings = await removePlanner(us, planner);
  await settings.goto("/seating");
  await page.waitForTimeout(8000);
  await shot(page, "a5");
  await expect(page.getByText(`${us.email}, in Seating`)).toHaveCount(0);
});

test("Removing your planner also removes the assistants they brought in", async ({ couple, person }) => {
  const us = await couple();
  const { planner } = await plannerOn(us, person);
  const assistant = await person("assistant");
  await join_(us, assistant, "assistant", planner);
  const page = await removePlanner(us, planner);
  await expect(page.getByText(assistant.email)).toHaveCount(0);
  await shot(page, "a6");
  expect((await assistant.context.request.get(`/api/documents?wedding=${us.weddingId}`)).status()).toBe(404);
});

test("A planner you remove cannot open your old guest link once you make new links", async ({ couple, person, anyone }) => {
  const us = await couple();
  const { planner } = await plannerOn(us, person);
  const { url } = await guestLink(us.context);
  await removePlanner(us, planner);
  const holder = await (await anyone()).newPage();
  await holder.goto(url);
  await expect(holder.getByText(/not live/i)).toBeVisible();
  await shot(holder, "a7");
});

test("Taking a guest link down stops it working", async ({ couple, anyone }) => {
  const us = await couple();
  const { page, url } = await guestLink(us.context);
  const guest = await (await anyone()).newPage();
  await guest.goto(url);
  await expect(guest.getByRole("textbox").first()).toBeVisible();
  await page.getByRole("button", { name: "Take it down" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Take it down" }).click();
  await expect(page.getByRole("button", { name: "Publish a link" })).toBeVisible();
  await guest.reload();
  await expect(guest.getByText(/not live/i)).toBeVisible();
  await shot(guest, "a8");
});

test("A guest link carries no email addresses, dietary needs, notes or anyone who declined", async ({ couple, anyone }) => {
  const us = await couple();
  await plant(us);
  const { url } = await guestLink(us.context);
  const context = await anyone();
  await capture(context);
  const guest = await context.newPage();
  await guest.goto(url);
  const inside = await opened(guest);
  await shot(guest, "a9");
  expect(inside).toContain(guestsOf((await stored(us, us.weddingId)).document)[5].lastName);
  for (const secret of ["zzmail", "ZZNOTE", "ZZDIET", "Zzdeclined", "07700 900999", "ZZTEAMNOTE"]) expect(inside, secret).not.toContain(secret);
});

async function crewLink(us: Couple, name: string, open_: (page: Page) => Promise<void>) {
  const page = await open(us.context, "/delegation");
  await synced(page);
  await open_(page);
  await page.getByRole("button", { name: `Make ${name} a link` }).click();
  const field = page.getByLabel(`${name}'s link`);
  await expect(field).toHaveValue(/#/);
  return { page, url: await field.inputValue(), field };
}
/** Unfold every panel: a supplier's and a helper's link sit inside one. */
const unfold = async (page: Page) => {
  await expect(page.getByRole("heading", { name: "Crew" })).toBeVisible();
  await page.locator("details").first().waitFor();
  await page.evaluate(() => document.querySelectorAll("details").forEach((el) => (el.open = true)));
};

test("A supplier's link never carries your guest list or another supplier's details", async ({ couple, anyone }) => {
  const us = await couple();
  await plant(us);
  const name = "Eleanor Vane Photography";
  const { page, url } = await crewLink(us, name, unfold);
  for (const box of await page.getByRole("group", { name: "Their link also shows" }).getByRole("checkbox").all()) await box.check();
  await page.waitForTimeout(6000);
  const context = await anyone();
  await capture(context);
  const supplier = await context.newPage();
  await supplier.goto(url);
  const inside = await opened(supplier);
  await shot(supplier, "a10");
  for (const secret of ["zzmail", "ZZNOTE", "Zzcoming", "Zzguest", "Zzdeclined", "07700 900999", "zzcaterer", "ZZTEAMNOTE"]) expect(inside, secret).not.toContain(secret);
  const hidden = guestsOf((await stored(us, us.weddingId)).document).filter((g) => inside.includes(nameOf(g))).map(nameOf);
  expect(hidden.length, `guest names: ${hidden.join(", ")}`).toBe(0);
});

test("A helper's link never carries dietary needs, guests' email addresses or the guest list", async ({ couple, anyone }) => {
  const us = await couple();
  await plant(us);
  const doc = (await stored(us, us.weddingId)).document;
  const team = doc.crew.teams[0];
  const helper = doc.crew.people.find((p: any) => p.teamId === team.id) ?? doc.crew.people[0];
  const { url } = await crewLink(us, helper.name, unfold);
  const context = await anyone();
  await capture(context);
  const theirs = await context.newPage();
  await theirs.goto(url);
  const inside = await opened(theirs);
  await shot(theirs, "a11");
  for (const secret of ["zzmail", "ZZDIET", "ZZNOTE", "Zzcoming", "Zzguest", "Zzdeclined", "zzcaterer", "ZZTEAMNOTE"]) expect(inside, secret).not.toContain(secret);
});

test("When a supplier confirms, you see it, and you are told if their sheet then changes", async ({ couple, anyone }) => {
  const us = await couple();
  const name = "Eleanor Vane Photography";
  const { page, url } = await crewLink(us, name, unfold);
  const supplier = await (await anyone()).newPage();
  await supplier.goto(url);
  await supplier.getByRole("button", { name: "Confirm" }).click();
  await expect(supplier.getByText(/confirmed/i).first()).toBeVisible();
  await page.reload();
  await unfold(page);
  await expect(page.getByText(/^Confirmed .*\. It updates/)).toBeVisible();
  const links = page.waitForResponse((r) => r.url().includes("/api/suppliers?"));
  await page.goto("/settings");
  await synced(page);
  await links;
  await page.waitForTimeout(1500);
  const sent = page.waitForResponse((r) => r.url().includes("/api/suppliers") && r.request().method() === "PUT", { timeout: 30_000 });
  await page.getByRole("textbox", { name: "Venue", exact: true }).fill("Zz New Barn");
  await page.keyboard.press("Tab");
  await sent;
  await page.goto("/delegation");
  await synced(page);
  await unfold(page);
  await expect(page.getByText(/their sheet has changed since/)).toBeVisible({ timeout: 25_000 });
  await shot(page, "a12");
});

test("A planner's private notes and fees about you cannot be read by you or their assistant", async ({ couple, person }) => {
  const us = await couple();
  const { planner } = await plannerOn(us, person);
  const assistant = await person("assistant");
  await join_(us, assistant, "assistant", planner);
  const { id: account } = await db(planner);
  const unpaid = { amount: 0, due: "", paid: false };
  await planner.call("PUT", "/api/planner/clients", { account, id: crypto.randomUUID(), weddingId: us.weddingId, version: 0, content: { name: "Zz Client", stage: "booked", date: "", contact: "", notes: "ZZPRIVATE fussy", deposit: { amount: 4321, due: "", paid: false }, balance: unpaid, commission: 0, todos: [] } });
  for (const who of [us, assistant]) {
    expect(await (await who.context.request.get("/api/planner/clients")).text()).not.toContain("ZZPRIVATE");
    const direct = await db(who);
    for (const table of ["planner_clients", "planner_bills", "planner_payment", "planner_recipe", "planner_messages", "planner_suppliers", "planner_enquiries", "planner_calendar", "quote_links"]) {
      expect((await direct.client.from(table).select("*")).data ?? [], table).toEqual([]);
    }
    expect((await direct.client.storage.from("planner-files").list(account)).data ?? []).toEqual([]);
  }
  const page = await open(us.context, "/weddings");
  await page.waitForTimeout(3000);
  await shot(page, "a13");
  await expect(page.locator("body")).not.toContainText("ZZPRIVATE");
});

test("An assistant can edit your wedding but cannot invite or remove anyone", async ({ couple, person }) => {
  const us = await couple();
  const { planner } = await plannerOn(us, person);
  const assistant = await person("assistant");
  await join_(us, assistant, "assistant", planner);
  await change(assistant, us.weddingId, (d) => (d.event.venueName = "Zz Assistant Hall"));
  expect((await stored(us, us.weddingId)).document.event.venueName).toBe("Zz Assistant Hall");
  const direct = await db(assistant);
  const ids = [(await db(us)).id, (await db(planner)).id];
  for (const role of ["partner", "planner", "assistant"]) {
    expect((await direct.client.rpc("create_invite", { p_wedding_id: us.weddingId, p_invited_email: "x@example.test", p_role: role })).error).not.toBeNull();
  }
  for (const id of ids) {
    for (const fn of ["remove_member", "remove_member_and_renew_links"]) {
      expect((await direct.client.rpc(fn, { p_wedding_id: us.weddingId, p_user_id: id })).error).not.toBeNull();
    }
  }
  const page = await open(assistant.context, `/open/${us.weddingId}`);
  await page.waitForTimeout(2000);
  await page.goto("/settings?tab=account");
  await synced(page);
  await expect(page.getByText(us.email)).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copy an invite link" })).toHaveCount(0);
  await shot(page, "a14");
});

test("A planner cannot remove either of you", async ({ couple, person }) => {
  const us = await couple();
  const { planner } = await plannerOn(us, person);
  const direct = await db(planner);
  const me = (await db(us)).id;
  for (const fn of ["remove_member", "remove_member_and_renew_links"]) {
    expect((await direct.client.rpc(fn, { p_wedding_id: us.weddingId, p_user_id: me })).error).not.toBeNull();
  }
  const reply = await planner.context.request.delete("/api/accounts/members", { data: { weddingId: us.weddingId, userId: me, renewLinks: false } });
  expect(reply.ok()).toBe(false);
  const page = await open(planner.context, "/settings?tab=account");
  await synced(page);
  await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
  await shot(page, "a15");
});

/* ---------------------------------------------------------------- lost data */

test("Without an account, your guest list never leaves your browser", async ({ anyone }) => {
  const context = await anyone();
  const page = await context.newPage();
  const sent: string[] = [];
  const offsite: string[] = [];
  context.on("request", (r) => {
    sent.push(`${r.url()} ${r.postData() ?? ""}`);
    if (!/^(http:\/\/localhost:3200|data:|blob:)/.test(r.url())) offsite.push(r.url());
  });
  await page.goto("/guests");
  await addGuest(page, "Zzsecret", "Visitorguest");
  await page.getByRole("button", { name: "Done" }).click();
  await page.reload();
  await expect(food(page, "Zzsecret Visitorguest")).toBeVisible();
  await page.waitForTimeout(3000);
  await shot(page, "d1");
  expect(sent.filter((s) => /Zzsecret|Visitorguest/i.test(s))).toEqual([]);
  expect(offsite).toEqual([]);
});

test("What you type is still there if you reload straight away", async ({ couple }) => {
  const us = await couple();
  const page = await guestsPage(us.context);
  await addGuest(page, "Zzquick", "Reload");
  await page.reload();
  await expect(food(page, "Zzquick Reload")).toBeVisible();
  await expect.poll(async () => JSON.stringify((await stored(us, us.weddingId)).document), { timeout: 20_000 }).toContain("Zzquick");
  await shot(page, "d2");
});

async function two(us: Couple, person: (r: string) => Promise<Person>) {
  const partner = await person("partner");
  await join_(us, partner, "partner");
  const mine = await guestsPage(us.context);
  const theirs = await guestsPage(partner.context);
  const names = guestsOf((await stored(us, us.weddingId)).document).map(nameOf);
  return { partner, mine, theirs, names };
}

test("When two of you change different things at once, both changes are kept", async ({ couple, person }) => {
  const us = await couple();
  const { mine, theirs, names } = await two(us, person);
  await Promise.all([setFood(mine, names[2]!, "ZZ-MINE"), setFood(theirs, names[7]!, "ZZ-THEIRS")]);
  // Looked for one by one: a single pattern for both takes half a minute on a whole wedding holding only one.
  const kept = async () => {
    const saved = JSON.stringify((await stored(us, us.weddingId)).document);
    return ["ZZ-MINE", "ZZ-THEIRS"].filter((food) => saved.includes(food));
  };
  await expect.poll(kept, { timeout: 25_000 }).toEqual(["ZZ-MINE", "ZZ-THEIRS"]);
  await expect(food(mine, names[7]!)).toContainText("ZZ-THEIRS", { timeout: 20_000 });
  await expect(food(theirs, names[2]!)).toContainText("ZZ-MINE", { timeout: 20_000 });
  await shot(mine, "d3");
});

test("When two of you change the same thing, you are asked and neither is silently lost", async ({ couple, person }) => {
  const us = await couple();
  const { mine, theirs, names } = await two(us, person);
  await theirs.context().setOffline(true);
  await setFood(theirs, names[2]!, "ZZ-THEIRS");
  await setFood(mine, names[2]!, "ZZ-MINE");
  await synced(mine);
  await expect.poll(async () => JSON.stringify((await stored(us, us.weddingId)).document), { timeout: 20_000 }).toContain("ZZ-MINE");
  await theirs.context().setOffline(false);
  const asked = theirs.getByRole("button", { name: /^Needs you\./ });
  await expect(asked).toBeVisible({ timeout: 30_000 });
  expect(JSON.stringify((await stored(us, us.weddingId)).document)).toContain("ZZ-MINE");
  await theirs.goto("/settings?tab=account");
  await theirs.getByRole("button", { name: "Sync & history" }).click();
  const box = theirs.getByRole("region", { name: "Changed on both sides" });
  await expect(box).toContainText("ZZ-MINE", { timeout: 20_000 });
  await expect(box).toContainText("ZZ-THEIRS");
  await shot(theirs, "d4");
});

test("Changes made with no signal reach your account when you are back", async ({ couple }) => {
  const us = await couple();
  const page = await guestsPage(us.context);
  const name = nameOf(guestsOf((await stored(us, us.weddingId)).document)[2]);
  await us.context.setOffline(true);
  await setFood(page, name, "ZZ-OFFLINE");
  await expect(page.getByRole("button", { name: /^Offline\./ })).toBeVisible();
  await shot(page, "d5");
  await page.close();
  await us.context.setOffline(false);
  await guestsPage(us.context);
  await expect.poll(async () => JSON.stringify((await stored(us, us.weddingId)).document), { timeout: 20_000 }).toContain("ZZ-OFFLINE");
});

test("If a change cannot be saved to your account, the page says so", async ({ couple }) => {
  const us = await couple();
  const page = await guestsPage(us.context);
  const names = guestsOf((await stored(us, us.weddingId)).document).map(nameOf);
  await us.context.route("**/api/documents?*", (route) => (route.request().method() === "PUT" ? route.fulfill({ status: 500, body: "{}" }) : route.continue()));
  await setFood(page, names[2]!, "ZZ-FAILS");
  await expect(page.getByRole("button", { name: /^Not synced\./ })).toBeVisible();
  await shot(page, "d6");
  await us.context.unroute("**/api/documents?*");
  // Signed out underneath an open page: it must not go on saying it is synced.
  await us.context.clearCookies();
  await setFood(page, names[3]!, "ZZ-SIGNEDOUT");
  await page.waitForTimeout(5000);
  await shot(page, "d6b");
  await expect(page.getByText("Saved on this device and to your account.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Not synced|Not saved|Needs you)\./ })).toBeVisible();
});

test("If your partner deletes guests by mistake, you can put an earlier version back", async ({ couple, person }) => {
  const us = await couple();
  const { mine, theirs, names } = await two(us, person);
  const name = names[2]!;
  await theirs.getByRole("checkbox", { name: `Tick ${name}`, exact: true }).check();
  await theirs.getByRole("button", { name: "Take off the list" }).click();
  await theirs.getByRole("dialog").getByRole("button", { name: /take|remove|delete/i }).click();
  await expect.poll(async () => guestsOf((await stored(us, us.weddingId)).document).map(nameOf).includes(name), { timeout: 20_000 }).toBe(false);
  await mine.goto("/settings?tab=account");
  await synced(mine);
  await mine.getByRole("button", { name: "Sync & history" }).click();
  const versions_ = mine.getByRole("region", { name: "Saved versions" });
  await expect(versions_.getByRole("listitem").nth(1)).toBeVisible();
  await versions_.getByRole("button", { name: /put .*back|restore/i }).first().click();
  await mine.getByRole("dialog").last().getByRole("button", { name: /put|restore/i }).last().click();
  await expect.poll(async () => guestsOf((await stored(us, us.weddingId)).document).map(nameOf).includes(name), { timeout: 20_000 }).toBe(true);
  await shot(mine, "d7");
});

test("If you delete a guest by mistake, you can still get them back after closing the page", async ({ couple }) => {
  const us = await couple();
  const page = await guestsPage(us.context);
  const name = nameOf(guestsOf((await stored(us, us.weddingId)).document)[2]);
  await page.getByRole("checkbox", { name: `Tick ${name}`, exact: true }).check();
  await page.getByRole("button", { name: "Take off the list" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /take|remove|delete/i }).click();
  await expect.poll(async () => guestsOf((await stored(us, us.weddingId)).document).map(nameOf).includes(name), { timeout: 20_000 }).toBe(false);
  await page.close();
  const later = await open(us.context, "/settings?tab=account");
  await synced(later);
  await later.getByRole("button", { name: "Sync & history" }).click();
  await later.waitForTimeout(3000);
  await shot(later, "d8");
  const undo = await later.getByRole("button", { name: /^undo/i }).count();
  const versions = await later.getByRole("region", { name: "Saved versions" }).getByRole("button", { name: /put .*back|restore/i }).count();
  expect(undo + versions, "no undo and no earlier version offered").toBeGreaterThan(0);
});

test("A backup file brings back your whole wedding", async ({ couple }) => {
  const us = await couple();
  await change(us, us.weddingId, (d) => (d.zzFutureTool = { keep: "me" }));
  const page = await open(us.context, "/settings?tab=account");
  await synced(page);
  const before = (await stored(us, us.weddingId)).document;
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export backup" }).click()]);
  const path = await file.path();
  await change(us, us.weddingId, (d) => {
    guestsOf(d)[2].dietary = "ZZ-CHANGED";
    d.event.venueName = "Zz Wrong Venue";
    d.crew.teams = d.crew.teams.slice(1);
    d.crew.people.forEach((person: any) => (person.teamId = d.crew.teams.some((t: any) => t.id === person.teamId) ? person.teamId : d.crew.teams[0].id));
    d.zzFutureTool = { keep: "changed" };
  });
  await page.reload();
  await synced(page);
  await page.locator('input[type="file"][accept*="json"]').setInputFiles(path);
  await page.getByRole("button", { name: "Restore it" }).click({ timeout: 5000 }).catch(() => {});
  await expect.poll(async () => (await stored(us, us.weddingId)).document.event.venueName, { timeout: 20_000 }).toBe(before.event.venueName);
  const after = (await stored(us, us.weddingId)).document;
  for (const part of ["event", "guests", "crew", "stationery", "zzFutureTool"]) expect(after[part], part).toMatchObject(before[part]);
  await shot(page, "d9");
});

test("Editing one part of the wedding leaves everything else exactly as it was", async ({ couple }) => {
  const us = await couple();
  await change(us, us.weddingId, (d) => {
    d.zzFutureTool = { keep: "me" };
    guestsOf(d)[2].zzUnknownField = "keep";
    d.event.zzUnknownField = "keep";
  });
  const before = (await stored(us, us.weddingId)).document;
  const page = await guestsPage(us.context);
  await setFood(page, nameOf(guestsOf(before)[2]), "ZZ-EDIT");
  await expect.poll(async () => JSON.stringify((await stored(us, us.weddingId)).document), { timeout: 20_000 }).toContain("ZZ-EDIT");
  await shot(page, "d10");
  const after = (await stored(us, us.weddingId)).document;
  for (const part of ["event", "seating", "crew", "stationery", "ceremony", "boxes", "bar", "site", "zzFutureTool"]) expect(after[part], part).toEqual(before[part]);
  expect(guestsOf(after)[2].zzUnknownField).toBe("keep");
});

test("Deleting your account leaves the shared wedding with your partner", async ({ couple, person }) => {
  const us = await couple();
  const partner = await person("partner");
  await join_(us, partner, "partner");
  const before = await stored(us, us.weddingId);
  const page = await open(us.context, "/settings?tab=account");
  await synced(page);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete my account" }).click();
  await page.waitForURL(/\/login/);
  expect((await stored(partner, us.weddingId)).document).toEqual(before.document);
  const theirs = await guestsPage(partner.context);
  await expect(food(theirs, nameOf(guestsOf(before.document)[2]))).toBeVisible();
  await shot(theirs, "d11");
});

test("With the wedding open in two tabs, neither tab wipes the other's changes", async ({ couple }) => {
  const us = await couple();
  const one = await guestsPage(us.context);
  const other = await guestsPage(us.context);
  const names = guestsOf((await stored(us, us.weddingId)).document).map(nameOf);
  await setFood(one, names[2]!, "ZZ-TAB-ONE");
  await setFood(other, names[7]!, "ZZ-TAB-TWO");
  await setFood(one, names[9]!, "ZZ-TAB-ONE-AGAIN");
  await expect
    .poll(async () => JSON.stringify((await stored(us, us.weddingId)).document).match(/ZZ-TAB-[A-Z-]+/g)?.sort(), { timeout: 20_000 })
    .toEqual(["ZZ-TAB-ONE", "ZZ-TAB-ONE-AGAIN", "ZZ-TAB-TWO"]);
  await shot(other, "d12");
});

test("Undo takes back your own change and not your partner's", async ({ couple, person }) => {
  const us = await couple();
  const { mine, theirs, names } = await two(us, person);
  await setFood(mine, names[2]!, "ZZ-MINE");
  await expect(food(theirs, names[2]!)).toContainText("ZZ-MINE", { timeout: 20_000 });
  await setFood(theirs, names[7]!, "ZZ-THEIRS");
  await expect(food(mine, names[7]!)).toContainText("ZZ-THEIRS", { timeout: 20_000 });
  await mine.getByRole("button", { name: /^Undo/ }).first().click();
  await expect(food(mine, names[2]!)).not.toContainText("ZZ-MINE");
  await mine.waitForTimeout(3000);
  await shot(mine, "d13");
  expect(JSON.stringify((await stored(us, us.weddingId)).document)).toContain("ZZ-THEIRS");
});

const hall = { name: "Zz Hall", maxGuests: 80, stock: [{ type: "round", size: "5ft", seats: 8, quantity: 10 }], layouts: [] };

test("Only the venue can change its page, and taking it down stops the link", async ({ person, anyone }) => {
  const venue = await person("venue");
  const rival = await person("rival");
  const made = await venue.call("PUT", "/api/venues", hall);
  const owner = (await db(venue)).id;
  for (const who of [await db(rival), await db()]) {
    await who.client.from("venue_pages").update({ content: { ...hall, name: "Zz Hacked" } }).eq("owner", owner);
    await who.client.from("venue_pages").delete().eq("owner", owner);
    expect((await who.client.from("venue_pages").select("*")).data ?? []).toEqual([]);
  }
  const visitor = await (await anyone()).newPage();
  await visitor.goto(`/venue/${made.token}`);
  await expect(visitor.getByText("Zz Hall").first()).toBeVisible();
  await venue.call("DELETE", "/api/venues");
  await visitor.reload();
  await expect(visitor.getByRole("heading", { name: "Not this link" })).toBeVisible();
  await shot(visitor, "a16");
});

test("A planner's quote, once accepted, cannot be accepted again under another name", async ({ person, anyone }) => {
  const planner = await person("planner");
  const { client, id: account } = await db(planner);
  const unpaid = { amount: 0, due: "", paid: false };
  const record = crypto.randomUUID();
  await planner.call("PUT", "/api/planner/clients", { account, id: record, weddingId: null, version: 0, content: { name: "Zz Client", stage: "enquiry", date: "", contact: "", notes: "ZZPRIVATE", deposit: unpaid, balance: unpaid, commission: 0, todos: [] } });
  const { id } = await planner.call("POST", "/api/planner/bills", { account, client: record, kind: "quote", date: "2026-12-26", to: "Zz Client" });
  const { token, error } = (await client.from("quote_links").insert({ bill_id: id, owner: account }).select("token").single().then((r) => ({ token: (r.data as any)?.token, error: r.error })));
  expect(error).toBeNull();
  const first = await (await anyone()).newPage();
  await first.goto(`/quote/${token}`);
  const second = await (await anyone()).newPage();
  await second.goto(`/quote/${token}`);
  expect(await first.locator("body").innerText()).not.toContain("ZZPRIVATE");
  await expect(second.getByLabel("Type your name to accept")).toBeVisible();
  await first.getByLabel("Type your name to accept").fill("Zz First");
  await first.locator("form button[type=submit]").click();
  await expect(first.getByText(/Zz First/).first()).toBeVisible();
  await second.getByLabel("Type your name to accept").fill("Zz Second");
  await second.locator("form button[type=submit]").click();
  await second.waitForTimeout(2000);
  await second.reload();
  await expect(second.getByText(/Zz First/).first()).toBeVisible();
  await expect(second.locator("body")).not.toContainText("Zz Second");
  await shot(second, "a17");
});

test("A planner's client notes changed in one tab are not silently overwritten from another", async ({ person }) => {
  const planner = await person("planner");
  const { id: account } = await db(planner);
  const unpaid = { amount: 0, due: "", paid: false };
  const record = { account, id: crypto.randomUUID(), weddingId: null, content: { name: "Zz Client", stage: "enquiry", date: "", contact: "", notes: "start", deposit: unpaid, balance: unpaid, commission: 0, todos: [] } };
  await planner.call("PUT", "/api/planner/clients", { ...record, version: 0 });
  const tabs = [await open(planner.context, "/weddings"), await open(planner.context, "/weddings")];
  const notes: Locator[] = [];
  for (const tab of tabs) {
    await tab.getByRole("button", { name: "Client record" }).click();
    const box = tab.getByRole("textbox", { name: /notes/i }).first();
    await expect(box).toHaveValue("start");
    notes.push(box);
  }
  const save = async (i: number, text: string) => {
    await notes[i]!.fill(text);
    await notes[i]!.blur();
    await tabs[i]!.getByRole("button", { name: /^save/i }).first().click({ timeout: 3000 }).catch(() => {});
    await tabs[i]!.waitForTimeout(3000);
  };
  await save(0, "ZZ-FIRST-TAB");
  await save(1, "ZZ-SECOND-TAB");
  await shot(tabs[1]!, "d14");
  const kept = (await planner.call("GET", "/api/planner/clients")).clients[0].content.notes;
  expect(kept).toBe("ZZ-FIRST-TAB");
  await expect(tabs[1]!.getByText(/changed in another|reload/i).first()).toBeVisible();
});
