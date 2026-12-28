import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

/*
 * Clients live on the account, so their routes are answered here. What is worth
 * holding: an enquiry can be noted and read back, and the panel passes axe.
 */
test("an enquiry is noted, listed and opened again", async ({ page }) => {
  const clients: Array<{ id: string; version: number }> = [];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => {
    if (route.request().method() === "PUT") {
      clients.push(saved(route));
      return route.fulfill({ json: { client: clients.at(-1) } });
    }
    return route.fulfill({ json: { clients } });
  });

  await page.goto("/weddings");
  await page.getByRole("button", { name: "New enquiry" }).click();
  const panel = page.getByRole("dialog", { name: "New enquiry" });
  await panel.getByLabel("Names").fill("Gus and Hal");
  await panel.getByLabel("Your notes").fill("Met in December");
  await panel.getByLabel("New to-do").fill("Send the brochure");
  await panel.getByRole("button", { name: "Add to-do" }).click();
  // Unsaved work is not lost to a stray key.
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  const report = await new AxeBuilder({ page }).include("dialog[open]").analyze();
  expect(report.violations).toEqual([]);
  await panel.getByRole("button", { name: "Save" }).click();

  const list = page.getByRole("region", { name: "Enquiries and others" });
  await expect(list).toContainText("Gus and Hal");
  await list.getByRole("button", { name: "Client record" }).click();
  await expect(page.getByRole("dialog").getByLabel("Your notes")).toHaveValue("Met in December");
  await expect(page.getByRole("dialog").getByLabel("Send the brochure")).not.toBeChecked();
});

test("a save that is refused keeps the panel and says why; a to-do left in the box is saved", async ({ page }) => {
  let refuse = true;
  const sent: Array<{ content: { todos: Array<{ text: string }> } }> = [];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => {
    if (route.request().method() !== "PUT") return route.fulfill({ json: { clients: [] } });
    if (refuse) return route.fulfill({ status: 500, json: { error: "Something went wrong. Please try again." } });
    sent.push(route.request().postDataJSON() as (typeof sent)[number]);
    return route.fulfill({ json: { client: saved(route) } });
  });

  await page.goto("/weddings");
  await page.getByRole("button", { name: "New enquiry" }).click();
  const panel = page.getByRole("dialog", { name: "New enquiry" });
  await panel.getByLabel("Names").fill("Gus and Hal");
  await panel.getByLabel("New to-do").fill("Send the brochure");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Something went wrong. Please try again.");
  await expect(panel.getByLabel("Names")).toHaveValue("Gus and Hal");

  refuse = false;
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel).toBeHidden();
  expect(sent[0]!.content.todos.map((t) => t.text)).toEqual(["Send the brochure"]);
});

test("a planner adds a contract to a client, shares one with the couple, removes another", async ({ page }) => {
  const record = {
    id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c34",
    weddingId: "w-1",
    version: 1,
    content: {
      name: "Gus and Hal",
      stage: "enquiry",
      date: "",
      contact: "",
      notes: "",
      deposit: { amount: 0, due: "", paid: false },
      balance: { amount: 0, due: "", paid: false },
      commission: 0,
      todos: [],
    },
  };
  let files: Array<{ name: string; size: number; url: string }> = [];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [record] } }));
  await page.route("**/api/planner/files**", (route) => {
    const method = route.request().method();
    if (method === "GET") return route.fulfill({ json: { files } });
    if (route.request().url().endsWith("/share")) {
      files = [];
      return route.fulfill({ json: { shared: "contract.pdf" } });
    }
    if (method === "DELETE") {
      files = [];
      return route.fulfill({ json: { removed: "contract.pdf" } });
    }
    return route.fulfill({ json: { uploadUrl: "/upload-here" } });
  });
  await page.route("**/api/planner/bills**", (route) => route.fulfill({ json: { bills: [] } }));
  await page.route("**/upload-here", (route) => {
    files = [{ name: "contract.pdf", size: 2048, url: "/contract.pdf" }];
    return route.fulfill({ json: {} });
  });

  await page.goto("/weddings");
  await page.getByRole("button", { name: "Client record" }).click();
  const panel = page.getByRole("dialog");
  await expect(panel).toContainText("Nothing yet.");
  await panel.getByLabel("Add a file").setInputFiles({ name: "contract.pdf", mimeType: "application/pdf", buffer: Buffer.from("made up") });
  await expect(panel.getByRole("link", { name: "contract.pdf" })).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);

  await panel.getByRole("button", { name: "Share contract.pdf with the couple" }).press("Enter");
  await page.getByRole("button", { name: "Share", exact: true }).press("Enter");
  await expect(panel).toContainText("Nothing yet.");

  await panel.getByLabel("Add a file").setInputFiles({ name: "contract.pdf", mimeType: "application/pdf", buffer: Buffer.from("made up") });
  await panel.getByRole("button", { name: "Delete contract.pdf" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Delete", exact: true }).last().press("Enter");
  await expect(panel).toContainText("Nothing yet.");
});

test("a planner writes an invoice and saves it", async ({ page }) => {
  const id = "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c35";
  const content = { kind: "invoice", number: "2026-001", date: "2026-12-24", due: "", to: "Gus and Hal", lines: [{ text: "", amount: 0 }], vat: 0, notes: "", paid: false };
  const sent: Array<{ content: { lines: unknown[] } }> = [];
  await page.route("**/api/planner/brand", (route) => route.fulfill({ json: { brand: null, account: "me" } }));
  await page.route("**/api/planner/bills**", (route) => {
    if (route.request().method() !== "PUT") return route.fulfill({ json: { account: "me", id, version: 1, content } });
    sent.push(route.request().postDataJSON() as (typeof sent)[number]);
    return route.fulfill({ json: { version: 2 } });
  });

  await page.goto(`/weddings/bill/${id}`);
  await expect(page).toHaveTitle("Invoice 2026-001");
  await page.getByLabel("Line 1").fill("Planning");
  await page.getByLabel("Amount (£)").fill("1200");
  await page.getByLabel("VAT %").fill("12.5");
  await expect(page.getByRole("article", { name: "What prints" })).toContainText("£1,350.00");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // A header link must not drop the unsaved invoice without asking.
  const asked = page.waitForEvent("dialog");
  void page.getByRole("link", { name: "Guests", exact: true }).first().press("Enter");
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await expect(page.getByLabel("Line 1")).toHaveValue("Planning");
  await page.getByRole("button", { name: "Save", exact: true }).press("Enter");
  await expect(page.getByRole("button", { name: "Saved" })).toBeDisabled();
  expect(sent[0]!.content.lines).toEqual([{ text: "Planning", amount: 1200 }]);
});

/** What the route answers a save with: the record, one version on. */
function saved(route: Route) {
  const record = route.request().postDataJSON() as { id: string; version: number };
  return { ...record, version: record.version + 1 };
}

async function answer(page: Page, save: (version: number) => number) {
  let weddings = 0;
  // The header reads the same address; only a POST makes a wedding.
  await page.route("**/api/accounts/weddings", (route) =>
    route.fulfill({ json: route.request().method() === "POST" ? { weddingId: `wedding-${++weddings}` } : { weddings: [], me: "me" } }),
  );
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  // Once a record is saved the panel lists its files and bills.
  await page.route("**/api/planner/bills**", (route) => route.fulfill({ json: { bills: [] } }));
  await page.route("**/api/planner/files**", (route) => route.fulfill({ json: { files: [] } }));
  await page.route("**/api/planner/clients", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { clients: [] } });
    const status = save((route.request().postDataJSON() as { version: number }).version);
    return route.fulfill({ status, json: status === 200 ? { client: saved(route) } : { error: "Something went wrong. Please try again." } });
  });
  await page.goto("/weddings");
  await page.getByRole("button", { name: "New enquiry" }).click();
  await page.getByRole("dialog").getByLabel("Names").fill("Gus and Hal");
  return () => weddings;
}

test("Escape twice keeps unsaved work, and closing hands focus back", async ({ page }) => {
  await answer(page, () => 200);
  // The panel is held from the moment it has something to lose, a tick after the typing.
  await expect(page.getByRole("dialog")).toHaveAttribute("closedby", "none");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(page.getByRole("button", { name: "New enquiry" })).toBeFocused();
});

test("starting a wedding from an enquiry asks nothing about leaving, and a retry makes no second wedding", async ({ page }) => {
  const versions: number[] = [];
  const made = await answer(page, (version) => (versions.push(version) === 2 ? 500 : 200));
  const prompts: string[] = [];
  page.on("dialog", (dialog) => {
    prompts.push(dialog.type());
    void dialog.accept();
  });
  const start = page.getByRole("button", { name: "Start their wedding" });
  await start.click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await start.click();
  await page.waitForURL(/open\/wedding-1|welcome/);
  expect(made()).toBe(1);
  // Each write follows on from the one before, the retry too.
  expect(versions).toEqual([0, 1, 1, 2]);
  expect(prompts).toEqual([]);
});

test("no record can be opened or made for a wedding until the records have loaded", async ({ page }) => {
  const weddings = [{ weddingId: "w1", role: "planner", names: "Eve and Fin", date: "2099-06-01", savedAt: null, state: { left: 0, blocking: 0, next: null, owed: 0, pressing: [] } }];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings, me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ status: 500, json: { error: "Something went wrong. Please try again." } }));
  await page.route("**/api/planner/news?*", (route) => route.fulfill({ json: { replies: {}, confirmations: {}, changed: [] } }));

  await page.goto("/weddings");
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Eve and Fin");
  await expect(page.getByRole("button", { name: "Client record" })).toHaveCount(0);
  // Saving a new one would leave a part list, which reads as loaded.
  await expect(page.getByRole("button", { name: "New enquiry" })).toBeDisabled();
});

test("what cannot wait is listed first, with a way to it", async ({ page }) => {
  const state = { left: 1, blocking: 0, next: null, owed: 0, pressing: [{ id: "unconfirmed-teams", message: "Band has not confirmed yet.", href: "/delegation" }] };
  const weddings = [{ weddingId: "w1", role: "planner", names: "Eve and Fin", date: "2099-06-01", savedAt: null, state }];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings, me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));

  await page.goto("/weddings");
  const due = page.getByRole("region", { name: "Needs you now" });
  await expect(due).toContainText("Band has not confirmed yet.");
  await expect(due.getByRole("link", { name: /^Sort it: Eve and Fin/ })).toHaveAttribute("href", /w1\?next=%2Fdelegation$/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("on a phone, a wedding's details are not squeezed by its buttons", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const weddings = [{ weddingId: "w1", role: "planner", names: "Eve and Fin", date: "2099-06-01", savedAt: null, state: { left: 0, blocking: 0, next: null, owed: 0, pressing: [] } }];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings, me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));

  await page.goto("/weddings");
  await expect(page.getByRole("button", { name: "Client record" })).toBeVisible();
  const details = await page.getByRole("region", { name: "Coming up" }).locator("li > div").boundingBox();
  expect(details!.width).toBeGreaterThanOrEqual(190);
});

test("a new client's wedding can start from the planner's library", async ({ page }) => {
  await page.route("**/api/library", (route) => route.fulfill({ json: { items: [{ id: "k1", kind: "checklist", name: "Barn wedding jobs", createdAt: "2026-12-01T00:00:00Z" }] } }));
  await page.route("**/api/library/k1", (route) => route.fulfill({ json: { content: { tasks: [{ label: "Book the marquee", daysBefore: 90 }] } } }));

  // A slow machine: leaving the page at once used to cut the save off.
  await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto("/welcome?new=1&client=1&next=%2Fchecklist");
  await page.getByLabel("One of the couple").fill("Eve");
  await page.getByLabel("Checklist").selectOption({ label: "Barn wedding jobs" });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Open their wedding" }).click();

  await page.waitForURL(/checklist/);
  await expect(page.getByRole("main")).toContainText("Book the marquee");
});

test("a planner gives their name, which couples and suppliers will see", async ({ page }) => {
  let saved: unknown;
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));
  await page.route("**/api/planner/brand", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { brand: null, account: "me" } });
    saved = route.request().postDataJSON();
    return route.fulfill({ json: {} });
  });

  await page.goto("/weddings");
  await page.getByText("Your settings").click();
  await page.getByRole("button", { name: "Your name and logo" }).click();
  await page.getByLabel("Business name").fill("Rowan Lane Weddings");
  await expect(page.getByRole("complementary", { name: "Planned by" })).toContainText("Rowan Lane Weddings");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("button", { name: "Save" })).toBeHidden();
  expect(saved).toMatchObject({ account: "me", brand: { name: "Rowan Lane Weddings", logo: "" } });
});

test("emailing a couple who have not joined says so, by keyboard", async ({ page }) => {
  const weddings = [{ weddingId: "w1", role: "planner", names: "Eve and Fin", date: "2099-06-01", savedAt: null, state: { left: 0, blocking: 0, next: null, owed: 0, pressing: [] } }];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings, me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));
  await page.route("**/api/accounts/members?*", (route) => route.fulfill({ json: { people: [] } }));
  // Unanswered here it fails, and arriving late would take the place of the message under test.
  await page.route("**/api/planner/messages", (route) => route.fulfill({ json: { messages: [], account: "me" } }));
  await page.goto("/weddings");
  await page.getByRole("button", { name: "Email the couple" }).press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Neither of the couple has joined Eve and Fin yet." })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a planner makes and stops their calendar link by keyboard", async ({ page }) => {
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));
  let token: string | null = null;
  await page.route("**/api/planner/calendar?account=me", (route) => {
    const method = route.request().method();
    if (method !== "GET") token = method === "POST" ? "a".repeat(64) : null;
    return route.fulfill({ json: { token } });
  });
  await page.goto("/weddings");
  await page.getByRole("button", { name: "Add your dates to your calendar" }).press("Enter");
  await page.getByRole("button", { name: "Make my calendar link" }).press("Enter");
  await expect(page.getByText(`/api/calendar/${"a".repeat(64)}`)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Stop this link" }).press("Enter");
  await expect(page.getByRole("button", { name: "Make my calendar link" })).toBeVisible();
});

test("opening an invoice does not drop unsaved notes on the record", async ({ page }) => {
  const record = {
    id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c36",
    weddingId: null,
    version: 1,
    content: { name: "Gus and Hal", stage: "enquiry", date: "", contact: "", notes: "", deposit: { amount: 0, due: "", paid: false }, balance: { amount: 0, due: "", paid: false }, commission: 0, todos: [] },
  };
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [record] } }));
  await page.route("**/api/planner/files**", (route) => route.fulfill({ json: { files: [] } }));
  await page.route("**/api/planner/bills**", (route) =>
    route.fulfill({ json: { bills: [{ id: "b1", kind: "invoice", number: "2026-001", paid: false, total: 0 }] } }),
  );

  await page.goto("/weddings");
  await page.getByRole("button", { name: "Client record" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Your notes").fill("Keep me");
  const asked = page.waitForEvent("dialog", { timeout: 5000 });
  const pressed = panel.getByRole("link", { name: "Invoice 2026-001" }).press("Enter");
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await expect(panel.getByLabel("Your notes")).toHaveValue("Keep me");
  // The press is still finishing when the dialog closes; ending the test first fails it.
  await pressed;
});

test("Ctrl+K does not drop an unsaved invoice without asking", async ({ page }) => {
  const id = "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c37";
  const content = { kind: "invoice", number: "2026-001", date: "2026-05-01", due: "", to: "", lines: [{ text: "", amount: 0 }], vat: 0, notes: "", paid: false };
  await page.route("**/api/planner/bills?*", (route) => route.fulfill({ json: { account: "me", id, version: 1, content } }));
  await page.route("**/api/planner/brand", (route) => route.fulfill({ json: { brand: null } }));
  await page.goto(`/weddings/bill/${id}`);
  await page.getByLabel("Line 1").fill("Planning");
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: /Find a guest/ }).fill("Guests");
  const asked = page.waitForEvent("dialog", { timeout: 5000 });
  // Picked by name: with Charis on, she is the first thing offered and Enter would ask her.
  const pressed = page.getByRole("option", { name: /^Page Guests$/ }).click();
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await expect(page.getByLabel("Line 1")).toHaveValue("Planning");
  await pressed;
});

test("payment details are saved once, and a late invoice can be chased", async ({ page }) => {
  const id = "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c38";
  const content = { kind: "invoice", number: "2026-003", date: "2026-05-01", due: "2026-05-15", to: "Gus and Hal", lines: [{ text: "Planning", amount: 500 }], vat: 0, notes: "", paid: false, payLink: "https://pay.example/me" };
  const sent: unknown[] = [];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));
  await page.route("**/api/planner/brand", (route) => route.fulfill({ json: { brand: null, account: "me" } }));
  await page.route("**/api/planner/payment", (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { account: "me", payment: { details: "", link: "" } } });
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/planner/bills?*", (route) => route.fulfill({ json: { account: "me", id, version: 1, contact: "gus@example.com", content } }));

  await page.goto("/weddings");
  await page.getByText("Your settings").press("Enter");
  await page.getByRole("button", { name: "Your payment details" }).press("Enter");
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Bank details and terms").fill("Sort 00-00-00");
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
  await panel.getByRole("button", { name: "Save" }).press("Enter");
  await expect(panel).toBeHidden();
  expect(sent).toEqual([{ account: "me", payment: { details: "Sort 00-00-00", link: "" } }]);

  await page.goto(`/weddings/bill/${id}`);
  await expect(page.getByRole("link", { name: "Chase by email" })).toHaveAttribute("href", /^mailto:gus@example\.com\?subject=Invoice%202026-003/);
  await expect(page.getByRole("article", { name: "What prints" })).toContainText("Pay online: https://pay.example/me");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a planner sees the year's money and downloads their invoices", async ({ page }) => {
  const year = new Date().getFullYear();
  const record = {
    id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c39",
    weddingId: null,
    version: 1,
    content: { name: "Gus and Hal", stage: "booked", date: "", contact: "", notes: "", deposit: { amount: 500, due: `${year}-01-01`, paid: true }, balance: { amount: 700, due: `${year}-03-01`, paid: false }, commission: 0, hours: 10, todos: [] },
  };
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [record] } }));
  await page.route("**/api/planner/files**", (route) => route.fulfill({ json: { files: [] } }));
  await page.route("**/api/planner/bills**", (route) =>
    route.fulfill({
      json: route.request().url().includes("all=") ? { account: "me", invoices: [{ number: "2026-001", date: "2026-01-01", due: "", to: "Gus and Hal", net: 500, tax: 0, total: 500, paid: true }] } : { bills: [] },
    }),
  );

  await page.goto("/weddings");
  await page.getByText("Your money").press("Enter");
  await expect(page.getByRole("definition").first()).toHaveText("£1,200.00");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download invoices (spreadsheet)" }).press("Enter");
  expect((await file).suggestedFilename()).toBe("invoices.csv");
  await page.getByRole("button", { name: "Client record" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("£120.00 an hour");
});

test("a planner finds a couple, sees a shared date and writes with a saved message", async ({ page }) => {
  const content = { stage: "enquiry", date: "2099-06-12", notes: "", deposit: { amount: 0, due: "", paid: false }, balance: { amount: 0, due: "", paid: false }, commission: 0, todos: [] };
  const clients = [
    { id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c40", weddingId: null, version: 1, content: { ...content, name: "Gus and Hal", contact: "07700 900123" } },
    { id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c41", weddingId: null, version: 1, content: { ...content, name: "Ada and Bo", contact: "" } },
  ];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients } }));
  await page.route("**/api/planner/messages", (route) => route.fulfill({ json: { account: "me", messages: [{ id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c42", title: "Menu choices", text: "Any news?" }] } }));
  await page.route("**/api/planner/files**", (route) => route.fulfill({ json: { files: [] } }));
  await page.route("**/api/planner/bills**", (route) => route.fulfill({ json: { bills: [] } }));

  await page.goto("/weddings");
  await expect(page.getByRole("list", { name: "Same date" })).toContainText("Gus and Hal and Ada and Bo are both on");
  await expect(page.getByRole("link", { name: "Call Gus and Hal" })).toHaveAttribute("href", "tel:07700900123");
  await page.getByLabel("Find a couple").fill("ada");
  await expect(page.getByRole("region", { name: "Enquiries and others" }).getByRole("listitem")).toHaveCount(1);
  await page.getByLabel("Find a couple").fill("gus");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("region", { name: "Enquiries and others" }).getByRole("button", { name: "Client record" }).press("Enter");
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Write with a saved message").selectOption({ label: "Menu choices" });
  await expect(panel.getByRole("link", { name: "Text it" })).toHaveAttribute("href", "sms:07700900123?body=Any%20news%3F");
  await panel.getByRole("button", { name: "Close" }).press("Enter");

  await page.getByText("Your settings").click();
  await page.getByRole("button", { name: "Your messages" }).press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Add a message" }).press("Enter");
  await expect(page.getByRole("dialog").getByLabel("Message 2 name")).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
});

test("a planner rates a supplier and keeps notes and files on them", async ({ page }) => {
  const supplier = { id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c50", name: "Petal & Stem", tag: "Florist", phone: "01632 960123", email: "", rating: 0, notes: "" };
  const saved: unknown[] = [];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));
  await page.route("**/api/planner/messages", (route) => route.fulfill({ json: { account: "me", messages: [] } }));
  await page.route("**/api/planner/files**", (route) => route.fulfill({ json: { files: [] } }));
  await page.route("**/api/planner/suppliers", async (route) => {
    if (route.request().method() === "PUT") saved.push(route.request().postDataJSON());
    await route.fulfill({ json: { account: "me", suppliers: [{ ...supplier, ...(saved.length ? { rating: 4, notes: "Always early" } : {}) }] } });
  });

  await page.goto("/weddings");
  await page.getByText("Your settings").click();
  await page.getByRole("button", { name: "Your suppliers" }).press("Enter");
  const panel = page.getByRole("dialog");
  await panel.getByRole("combobox", { name: "Supplier" }).selectOption({ label: "Petal & Stem" });
  await panel.getByLabel("Your rating").selectOption("4");
  await panel.getByLabel("Your notes").fill("Always early");
  await panel.getByRole("button", { name: "Save", exact: true }).press("Enter");
  await expect(panel.getByRole("button", { name: "Close" })).toBeVisible();
  expect(saved).toEqual([{ account: "me", name: "Petal & Stem", rating: 4, notes: "Always early" }]);
  await expect(panel.getByLabel("Add a file (up to 10 MB)")).toBeEnabled();
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
});

test("a planner adds their usual jobs to a couple, dated from the wedding", async ({ page }) => {
  const content = { stage: "enquiry", name: "Gus and Hal", date: "2099-06-12", contact: "", notes: "", deposit: { amount: 0, due: "", paid: false }, balance: { amount: 0, due: "", paid: false }, commission: 0, todos: [] };
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [{ id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c60", weddingId: null, version: 1, content }] } }));
  await page.route("**/api/planner/messages", (route) => route.fulfill({ json: { account: "me", messages: [] } }));
  await page.route("**/api/planner/recipe", (route) => route.fulfill({ json: { account: "me", jobs: [{ id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c61", text: "Chase menu choices", weeks: 8 }] } }));
  await page.route("**/api/planner/files**", (route) => route.fulfill({ json: { files: [] } }));
  await page.route("**/api/planner/bills**", (route) => route.fulfill({ json: { bills: [] } }));

  await page.goto("/weddings");
  await page.getByText("Your settings").click();
  await page.getByRole("button", { name: "Your usual jobs" }).press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Add a job" }).press("Enter");
  await expect(page.getByRole("dialog").getByLabel("Job 2", { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
  await page.getByRole("dialog").getByRole("button", { name: "Discard changes" }).press("Enter");

  await page.getByRole("region", { name: "Enquiries and others" }).getByRole("button", { name: "Client record" }).press("Enter");
  await expect(page.getByRole("dialog").getByRole("link", { name: "Email this week’s update" })).toHaveAttribute("href", /^mailto:\?subject=Your%20wedding%20this%20week/);
  await page.getByRole("dialog").getByRole("button", { name: "Add your usual jobs" }).press("Enter");
  await expect(page.getByRole("dialog").getByRole("checkbox", { name: "Chase menu choices (by 2099-04-17)" })).toBeVisible();
});

test("after the day a planner thanks a couple and tidies them away", async ({ page }) => {
  const content = { stage: "booked", name: "Gus and Hal", date: "2020-06-12", contact: "gus@example.com", notes: "", deposit: { amount: 0, due: "", paid: false }, balance: { amount: 0, due: "", paid: false }, commission: 0, todos: [] };
  let record = { id: "7b0f8f3e-1c3a-4a53-9a57-0d9f6b1a2c70", weddingId: null, version: 1, content: content as Record<string, unknown> };
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", async (route) => {
    if (route.request().method() === "PUT") record = { ...route.request().postDataJSON(), version: 2 };
    await route.fulfill({ json: route.request().method() === "PUT" ? { client: record } : { clients: [record] } });
  });
  await page.route("**/api/planner/messages", (route) => route.fulfill({ json: { account: "me", messages: [] } }));
  await page.route("**/api/planner/files**", (route) => route.fulfill({ json: { files: [] } }));
  await page.route("**/api/planner/bills**", (route) => route.fulfill({ json: { bills: [] } }));

  await page.goto("/weddings");
  await page.getByRole("button", { name: "Client record" }).press("Enter");
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("link", { name: "Email a thank-you" })).toHaveAttribute("href", /^mailto:gus@example\.com\?subject=Thank%20you/);
  await panel.getByLabel("Tidied away: off my lists").check();
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
  await panel.getByRole("button", { name: "Save", exact: true }).press("Enter");
  await expect(page.getByRole("region", { name: "Enquiries and others" })).toHaveCount(0);
  await page.getByText("Tidied away (1)").press("Enter");
  await expect(page.getByRole("region", { name: "Tidied away" }).getByRole("listitem")).toContainText("Gus and Hal");
});

test("a planner sees what arrived across couples since they last looked", async ({ page }) => {
  const state = { left: 0, blocking: 0, next: null, owed: 0, pressing: [] };
  const wedding = { weddingId: "w1", role: "planner", names: "Gus and Hal", date: "2099-06-12", savedAt: "2000-01-01T00:00:00.000Z", state };
  await page.addInitScript(() => localStorage.setItem("knotwork:planner-seen:me", "2026-01-02T00:00:00.000Z"));
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [wedding], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));
  await page.route("**/api/planner/messages", (route) => route.fulfill({ json: { account: "me", messages: [] } }));
  await page.route("**/api/planner/news?*", (route) => route.fulfill({ json: route.request().url().includes("since=2026-01-02") ? { replies: { w1: 3 }, confirmations: {}, changed: ["w1"] } : { replies: {}, confirmations: {}, changed: [] } }));

  await page.goto("/weddings");
  const since = page.getByRole("region", { name: "Since you last looked" });
  await expect(since).toContainText("Gus and Hal: 3 guest replies, someone else changed the plan.");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await since.getByRole("button", { name: "Mark as seen" }).press("Enter");
  await expect(since).toHaveCount(0);
});

// What leaves the browser is the point: codes, never names.
test("a planner asks Charis about every couple, and takes a supplier's email to one", async ({ page }) => {
  const weddings = [{ weddingId: "w-1", role: "planner", names: "Ivy and Jo", date: "2099-06-12", state: { pressing: [], replies: null } }];
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings, me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));
  await page.route("**/api/planner/news?*", (route) => route.fulfill({ json: { replies: {}, confirmations: {}, changed: [] } }));
  let sent = "";
  await page.route("**/api/planner/ask", (route) => {
    sent = route.request().postData()!;
    return route.fulfill({ body: "Nothing is late for W1." });
  });

  await page.goto("/weddings");
  const box = page.getByRole("region", { name: "Ask Charis" });
  await box.getByText("Ask Charis about all your weddings").click();
  await box.getByLabel("Your question").fill("Is anything late for Ivy?");
  await box.getByRole("button", { name: "Ask", exact: true }).press("Enter");
  await expect(box.getByRole("status")).toHaveText("Nothing is late for Ivy and Jo.");
  expect(sent).not.toContain("Ivy");
  expect((await new AxeBuilder({ page }).include('section[aria-label="Ask Charis"]').analyze()).violations).toEqual([]);

  await box.getByText("Got an email from a supplier?").click();
  await box.getByLabel("Which wedding is it about?").selectOption("w-1");
  await box.getByLabel("The email").fill("We can now arrive at 2pm, not 1pm");
  // The real `/open`, then the app reads the wedding it opened: only the account's answers are made up.
  await page.route("**/api/accounts/weddings", (route) => route.fulfill({ json: { weddings, me: "me" } }));
  await page.route("**/api/documents**", (route) => route.fulfill({ json: { weddingId: "w-1", document: null, version: 0 } }));
  await box.getByRole("button", { name: "Open their wedding with this" }).click();
  await expect(page.getByRole("textbox", { name: /Charis|Ask/ }).last()).toHaveValue("We can now arrive at 2pm, not 1pm");
});
