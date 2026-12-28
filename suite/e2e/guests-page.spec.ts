import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

/*
 * The Guests page changes the one list the tools read. What is worth holding
 * is that a change made here is the change Seating sees — the guest and the
 * table's list together — and that one undo takes a bulk change back whole.
 */
test("the ones still to seat are found, ticked, and seated together; one undo takes it back", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");

  const search = page.getByRole("search");
  await search.getByText("Filter, group and columns").click();
  await search.getByRole("combobox", { name: "Reply" }).selectOption({ label: "Yes" });
  await search.getByRole("combobox", { name: "Table" }).selectOption({ label: "No table yet" });
  const list = page.getByRole("table");
  await expect(list.getByRole("rowheader")).toHaveText(["Bartholomew Pemberton-Blythe", "Zainab Thistlewood"]);

  await page.getByRole("checkbox", { name: "Tick everyone shown" }).check();
  const ticked = page.getByRole("group", { name: "Change the ticked guests" });
  await expect(ticked).toContainText("2 guests ticked");
  await ticked.getByLabel("Move them to a table").selectOption({ label: "Table 13 — 8 free" });
  await expect(page.getByText("Nobody on the list matches.")).toBeVisible();

  // Seating reads the same: both at Table 13, and the table knows it.
  await page.getByRole("navigation", { name: "Tools" }).getByRole("link", { name: "Seating" }).click();
  await expect(page.getByRole("button", { name: "Table 13, 2 of 8 seats taken" })).toBeVisible();

  await page.goBack();
  await page.getByRole("button", { name: "Undo seating" }).click();
  await page.getByText("Filter, group and columns").click();
  await page.getByRole("search").getByRole("combobox", { name: "Reply" }).selectOption({ label: "Yes" });
  await page.getByRole("search").getByRole("combobox", { name: "Table" }).selectOption({ label: "No table yet" });
  await expect(page.getByRole("table").getByRole("rowheader")).toHaveCount(2);
});

test("a reply changed in its row is kept", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");

  await page.getByRole("searchbox").fill("Niamh MacIntyre");
  await openGuest(page, "Niamh MacIntyre");
  await page.getByLabel("Reply from Niamh MacIntyre").selectOption({ label: "Yes" });
  await page.getByLabel("What Niamh MacIntyre eats").fill("Coeliac");
  await page.keyboard.press("Enter");
  // Left by Escape, not Enter or Done: what was typed is still kept.
  await page.getByLabel("Niamh MacIntyre’s main course").fill("Sea bass");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("row", { name: /Niamh MacIntyre/ })).toContainText("Gluten-free");

  // Stored, and then reloaded into: what a reload reads is what was written.
  const niamh = async () =>
    Object.values((await storedDocument(page))["guests"] as Record<string, { firstName: string; lastName: string; rsvpStatus: string; dietaryRaw: string; entree: string }>).find(
      (guest) => guest.firstName === "Niamh" && guest.lastName === "MacIntyre",
    );
  await expect.poll(niamh).toMatchObject({ rsvpStatus: "confirmed", dietaryRaw: "Coeliac", entree: "Sea bass" });
  await page.reload();
  await page.getByRole("searchbox").fill("Niamh MacIntyre");
  await openGuest(page, "Niamh MacIntyre");
  await expect(page.getByLabel("Reply from Niamh MacIntyre")).toHaveValue("confirmed");
  await expect(page.getByLabel("What Niamh MacIntyre eats")).toHaveValue("Coeliac");
  await expect(page.getByLabel("Niamh MacIntyre’s main course")).toHaveValue("Sea bass");
});

test("a Yes draws its tick, and the count of yeses counts up to the new number", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  const yeses = page.getByText(/\d+ said yes/);
  const before = Number(/(\d+) said yes/.exec((await yeses.textContent()) ?? "")![1]);

  await page.getByRole("searchbox").fill("Niamh MacIntyre");
  const row = page.getByRole("row", { name: /Niamh MacIntyre/ });
  await expect(row.locator("path.animate-tick-draw")).toHaveCount(0);
  await openGuest(page, "Niamh MacIntyre");
  await page.getByLabel("Reply from Niamh MacIntyre").selectOption({ label: "Yes" });
  await page.getByRole("button", { name: "Done" }).click();
  await expect(row.locator("path.animate-tick-draw")).toHaveCount(1);
  await expect(yeses).toContainText(`${before + 1} said yes`);
});

test("guests are added one after another from the + box, and undo takes them back", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");

  await page.getByRole("button", { name: "Add guest" }).click();
  const box = page.getByRole("dialog", { name: "Add a guest" });
  await expect(box.getByRole("button", { name: "Add and next" })).toBeDisabled();

  // Edits within 700 ms share an undo step: hold the clock, so a slow machine cannot split the two adds.
  await page.clock.setFixedTime(new Date());
  await box.getByLabel("First name").fill("Testa");
  await box.getByLabel("Last name").fill("Onesmith");
  await box.getByLabel("Reply").selectOption({ label: "Yes" });
  await box.getByLabel("Last name").press("Enter");
  await expect(box.getByRole("status")).toHaveText("Added Testa Onesmith. 1 so far.");
  // Cleared for the next, with the first name box ready.
  await expect(box.getByLabel("First name")).toBeFocused();
  await expect(box.getByLabel("First name")).toHaveValue("");
  await expect(box.getByLabel("Reply")).toHaveValue("confirmed");

  await box.getByLabel("First name").fill("Testb");
  await box.getByLabel("Food").fill("vegetarian");
  await box.getByRole("button", { name: "Add and next" }).click();
  await expect(box.getByRole("status")).toContainText("2 so far");
  await box.getByRole("button", { name: "Done" }).click();

  await page.getByRole("searchbox").fill("Test");
  await expect(page.getByRole("table").getByRole("rowheader")).toHaveText(["Testa Onesmith", "Testb"]);

  await page.getByRole("button", { name: "Undo adding a guest" }).click();
  // Two adds within a moment share one undo step, as quick edits do everywhere.
  await expect(page.getByText("Nobody on the list matches.")).toBeVisible();
});

test("More holds the rest of a guest's fields; the tags carry on to the next guest, the rest do not", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  await page.getByRole("button", { name: "Add guest" }).click();
  const box = page.getByRole("dialog", { name: "Add a guest" });

  await box.getByLabel("First name").fill("Testc");
  await box.getByText("More", { exact: true }).click();
  await box.getByLabel("Known as").fill("Granny Test");
  await box.getByLabel("Main course").fill("Salmon");
  await box.getByLabel("Tags").fill("choir, choir, , bridge club");
  await box.getByLabel("Notes").fill("Near the door");
  const { violations } = await new AxeBuilder({ page }).include("dialog[open]").analyze();
  expect(violations).toEqual([]);
  await box.getByRole("button", { name: "Add and next" }).click();
  await box.getByLabel("First name").fill("Testd");
  await box.getByLabel("First name").press("Enter");
  await expect(box.getByRole("status")).toContainText("2 so far");

  const added = async (firstName: string) =>
    Object.values((await storedDocument(page)).guests as Record<string, Record<string, unknown>>).find((guest) => guest.firstName === firstName);
  await expect.poll(() => added("Testd")).toMatchObject({ knownAs: "", entree: "", notes: "", tags: ["choir", "bridge club"] });
  expect(await added("Testc")).toMatchObject({ knownAs: "Granny Test", entree: "Salmon", notes: "Near the door", tags: ["choir", "bridge club"] });
});

test("a household made from the ticked guests gathers them, is found again, and Seating has it", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  const search = page.getByRole("search");
  const list = page.getByRole("table");

  await search.getByLabel("Find").fill("Zainab Thistlewood");
  await page.getByRole("checkbox", { name: "Tick everyone shown" }).check();
  await page.getByLabel("Put them in a household").selectOption({ label: "New household…" });
  const box = page.getByRole("dialog", { name: "New household" });
  await expect(box.getByLabel("Name of the new household")).toHaveValue("Thistlewood");
  const { violations } = await new AxeBuilder({ page }).include("dialog[open]").analyze();
  expect(violations).toEqual([]);
  await box.getByRole("button", { name: "Make it" }).click();
  await expect(box).toBeHidden();

  // Another joins from their own panel.
  await search.getByLabel("Find").fill("Niamh MacIntyre");
  await openGuest(page, "Niamh MacIntyre");
  await page.getByLabel("Niamh MacIntyre’s household").selectOption({ label: "Thistlewood" });
  await page.getByRole("button", { name: "Done" }).click();

  await search.getByRole("button", { name: "Show everyone" }).click();
  await search.getByText("Filter, group and columns").click();
  await search.getByLabel("Gather by").selectOption({ label: "Household" });
  await expect(list.getByRole("row", { name: /Tick everyone in Thistlewood.*2 guests/ })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Ctrl+K goes to the family, and shows only them.
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: /^Find a guest/ }).fill("Thistlewood");
  await page.getByRole("option", { name: /^Household\s*Thistlewood/ }).click();
  await expect(page.getByText(/showing 2/)).toBeVisible();

  await expect
    .poll(async () => {
      const families = (await storedDocument(page)).seating.families as Record<string, { name: string; memberIds: string[] }>;
      return Object.values(families).find((family) => family.name === "Thistlewood")?.memberIds.length;
    })
    .toBe(2);
});

test("a household typed into the Add guest box is made once, and the next guests join it", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  await page.getByRole("button", { name: "Add guest" }).click();
  const box = page.getByRole("dialog", { name: "Add a guest" });

  await box.getByLabel("First name").fill("Teste");
  await box.getByLabel("Last name").fill("Testington");
  await box.getByLabel("Household (who shares their invitation)").selectOption({ label: "New household…" });
  await expect(box.getByLabel("Name of the new household")).toHaveValue("Testington");
  await box.getByRole("combobox", { name: "Group", exact: true }).selectOption({ label: "Work" });
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
  await box.getByRole("button", { name: "Add and next" }).click();
  await expect(box.getByRole("status")).toContainText("1 so far");
  await box.getByLabel("First name").fill("Testf");
  await box.getByLabel("First name").press("Enter");
  await expect(box.getByRole("status")).toContainText("2 so far");
  await box.getByRole("button", { name: "Done" }).click();

  await page.getByRole("searchbox").fill("Testington");
  await expect(page.getByRole("table").getByRole("rowheader")).toHaveText(["Teste Testington", "Testf"]);
  await openGuest(page, "Testf");
  await expect(page.getByLabel("Testf’s household").locator("option:checked")).toHaveText("Testington");
  await expect(page.getByLabel("Testf’s group").locator("option:checked")).toHaveText("Work");
});

test("a postal address typed once is the whole household's", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");

  const dialog = page.getByRole("dialog");
  const open = page.getByRole("button", { name: /^Edit / });
  await open.first().press("Enter");
  await dialog.getByLabel("Postal address").fill("14 Mill Lane\nLudlow SY8 1AA");
  await dialog.getByRole("button", { name: "Done" }).press("Enter");

  await open.first().press("Enter");
  await expect(dialog.getByLabel("Postal address")).toHaveValue("14 Mill Lane\nLudlow SY8 1AA");
});

test("a guest is ticked as a child by keyboard, and unticked", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");

  const dialog = page.getByRole("dialog");
  const open = page.getByRole("button", { name: /^Edit / }).first();
  const children = async () => Object.values((await storedDocument(page))["guests"] as Record<string, { child?: boolean }>).filter((guest) => guest.child).length;
  await open.press("Enter");
  await dialog.getByLabel("Child").press("Space");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog.getByRole("button", { name: "Done" }).press("Enter");
  await expect.poll(children).toBe(1);
  await expect(page.getByRole("rowheader").first()).toContainText("Child");

  await open.press("Enter");
  await dialog.getByLabel("Child").press("Space");
  await dialog.getByRole("button", { name: "Done" }).press("Enter");
  await expect.poll(children).toBe(0);
});

test("an evening guest is ticked by keyboard and no longer needs a seat", async ({ page }) => {
  await seedExampleWedding(page, undefined, {
    rsvp: { events: [{ id: "meal", name: "Meal", invited: { kind: "all" } }, { id: "eve", name: "Evening", invited: { kind: "all" }, meal: false }] },
  });
  await page.goto("/guests");

  await openGuest(page, "Charis Smith");
  const invited = page.getByRole("group", { name: "What Charis Smith is invited to" });
  await invited.getByRole("checkbox", { name: "Meal" }).press("Space");
  await expect(invited.getByRole("checkbox", { name: "Meal" })).not.toBeChecked();
  await expect(invited.getByRole("checkbox", { name: "Evening" })).toBeDisabled();
  // Their chair is freed with the tick.
  await expect(page.getByRole("combobox", { name: "Charis Smith’s table" })).toHaveValue("");

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);

  // Back on the list they are marked, and the Evening button finds them.
  await page.keyboard.press("Escape");
  await page.getByRole("group", { name: "Show", exact: true }).getByRole("button", { name: "Evening" }).press("Enter");
  await expect(page.getByRole("table").getByRole("rowheader")).toHaveText([/^Charis Smith.*Evening only/]);
});

test("the buttons above the list and the columns chosen on this device, by keyboard", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  const show = page.getByRole("group", { name: "Show", exact: true });
  const rows = page.getByRole("table").getByRole("rowheader");
  // Counted once the list is there.
  await expect(rows.first()).toBeVisible();
  const everyone = await rows.count();

  await show.getByRole("button", { name: "No table" }).press("Enter");
  await expect(show.getByRole("button", { name: "No table" })).toHaveAttribute("aria-pressed", "true");
  await expect(rows).not.toHaveCount(everyone);
  await show.getByRole("button", { name: "Everyone" }).press("Enter");
  await expect(rows).toHaveCount(everyone);

  await expect(page.getByRole("columnheader", { name: "Side" })).toHaveCount(0);
  await page.getByText("Filter, group and columns").press("Enter");
  await page.getByRole("checkbox", { name: "Side", exact: true }).press("Space");
  await expect(page.getByRole("columnheader", { name: "Side" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.reload();
  await expect(page.getByRole("columnheader", { name: "Side" })).toBeVisible();
});

/** A name opens everything about them. */
async function openGuest(page: Page, name: string) {
  await page.getByRole("button", { name: `Edit ${name}`, exact: true }).click();
}

test("closing a guest's panel puts focus back on their name, and taking them off asks on Cancel", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  const name = page.getByRole("button", { name: "Edit Alex Morgan", exact: true });
  await name.press("Enter");
  await page.getByRole("button", { name: "Done" }).press("Enter");
  await expect(name).toBeFocused();
  await name.press("Enter");
  await page.keyboard.press("Escape");
  await expect(name).toBeFocused();
  await name.press("Enter");
  await page.getByRole("button", { name: "Take off the list" }).press("Enter");
  await expect(page.getByRole("dialog").getByRole("button", { name: "Cancel" })).toBeFocused();
});

test("half an email or a blank first name keeps the panel open rather than being dropped", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  await openGuest(page, "Alex Morgan");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Email").fill("alex@");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog.getByLabel("Email")).toHaveValue("alex@");
  await page.keyboard.press("Escape");
  await expect(dialog.getByLabel("Email")).toHaveValue("alex@");
  // Chrome will not be refused twice running.
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(dialog.getByLabel("Email")).toHaveValue("alex@");
  await dialog.getByLabel("Email").fill("");
  await dialog.getByLabel("First name").fill("   ");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("First name").fill("Alex");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();
});

test("the buttons keep what was searched for, and Evening does not outlast a search from elsewhere", async ({ page }) => {
  await seedExampleWedding(page, undefined, {
    rsvp: { events: [{ id: "meal", name: "Meal", invited: { kind: "all" } }, { id: "eve", name: "Evening", invited: { kind: "all" }, meal: false }] },
  });
  await page.goto("/guests");
  const show = page.getByRole("group", { name: "Show", exact: true });
  await page.getByRole("searchbox").fill("Niamh");
  await show.getByRole("button", { name: "Waiting to reply" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("Niamh");

  await show.getByRole("button", { name: "Everyone" }).click();
  await openGuest(page, "Charis Smith");
  await page.getByRole("group", { name: "What Charis Smith is invited to" }).getByRole("checkbox", { name: "Meal" }).press("Space");
  await page.getByRole("button", { name: "Done" }).click();
  await show.getByRole("button", { name: "Evening" }).click();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: /^Find a guest/ }).fill("Niamh MacIntyre");
  await page.getByRole("option", { name: /^Guest\s*Niamh MacIntyre/ }).click();
  await expect(page.getByRole("table").getByRole("rowheader")).toHaveText([/^Niamh MacIntyre/]);
});
