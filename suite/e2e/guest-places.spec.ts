import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

/*
 * Groups and families on the Guests page, as cards of names. What is worth
 * holding is that everything can be done without dragging, that dragging does
 * the same thing, and that one undo takes a move back whole.
 */
async function openCards(page: Page) {
  await seedExampleWedding(page);
  await page.goto("/guests");
  await page.getByRole("group", { name: "Show guests as" }).getByRole("button", { name: "Groups and households" }).click();
}

const familyOf = async (page: Page, name: string) => {
  const { guests, seating } = (await storedDocument(page)) as unknown as {
    guests: Record<string, { firstName: string; lastName: string; familyId: string | null; groupId: string | null }>;
    seating: { groups: Record<string, { name: string }>; families: Record<string, { name: string }> };
  };
  const guest = Object.values(guests).find((g) => `${g.firstName} ${g.lastName}` === name)!;
  return { family: seating.families[guest.familyId ?? ""]?.name, group: seating.groups[guest.groupId ?? ""]?.name };
};

async function makeFamily(page: Page, name: string) {
  await page.getByRole("button", { name: "New household", exact: true }).click();
  const box = page.getByRole("dialog", { name: "New household" });
  await box.getByLabel("Name of the new household").fill(name);
  await box.getByRole("button", { name: "Make it" }).click();
  await expect(box).toBeHidden();
}

async function drag(page: Page, from: ReturnType<Page["locator"]>, to: ReturnType<Page["locator"]>) {
  // To the middle: a drop target near the window's edge makes the board scroll under the pointer, and the drop misses.
  await to.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await page.mouse.up();
}

test("ticked guests go into a new household by button, with the keyboard alone, and undo brings them back", async ({ page }) => {
  await openCards(page);
  await makeFamily(page, "Testington");
  const card = page.getByRole("region", { name: "Testington", exact: true });
  await expect(card).toContainText("0 guests");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  for (const name of ["Zainab Thistlewood", "Niamh MacIntyre"]) {
    const chip = page.getByRole("button", { name, exact: true });
    await chip.focus();
    await page.keyboard.press("Space");
    await expect(chip).toHaveAttribute("aria-pressed", "true");
  }
  await expect(page.getByRole("group", { name: "Move the ticked guests" })).toContainText("2 guests ticked");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await card.getByRole("button", { name: /^Put 2 here/ }).press("Enter");
  await expect(card).toContainText("2 guests");
  await expect(page.getByRole("group", { name: "Move the ticked guests" })).toBeHidden();
  await expect.poll(() => familyOf(page, "Zainab Thistlewood")).toEqual({ family: "Testington", group: undefined });

  await page.getByRole("button", { name: "Undo groups and households" }).click();
  await expect.poll(() => familyOf(page, "Zainab Thistlewood")).toEqual({ family: undefined, group: undefined });
});

test("a name drags into a household, the household drags into a group, and Edit renames, moves and removes it", async ({ page }) => {
  await openCards(page);
  await makeFamily(page, "Testington");
  await page.getByRole("searchbox").fill("Zainab Thistlewood");
  const family = page.getByRole("region", { name: /Testington$/ });
  await drag(page, page.getByRole("button", { name: "Zainab Thistlewood", exact: true }), family);
  await expect(family).toContainText("1 guest");
  await expect(family.getByRole("button", { name: "Zainab Thistlewood" })).toHaveAttribute("aria-pressed", "false");

  await drag(page, family.getByRole("heading").getByText("Testington", { exact: true }), page.getByRole("region", { name: "Work", exact: true }).getByRole("heading", { level: 2 }));
  await expect(page.getByRole("region", { name: "Work › Testington" })).toBeVisible();
  await expect.poll(() => familyOf(page, "Zainab Thistlewood")).toEqual({ family: "Testington", group: "Work" });

  await page.getByRole("button", { name: "Edit Testington" }).click();
  const box = page.getByRole("dialog", { name: "Edit Testington" });
  expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
  await box.getByLabel("Name", { exact: true }).fill("Testerly");
  await box.getByRole("button", { name: "Save" }).click();
  await expect(box).toBeHidden();
  await expect.poll(() => familyOf(page, "Zainab Thistlewood")).toEqual({ family: "Testerly", group: "Work" });

  await page.getByRole("button", { name: "Edit Testerly" }).click();
  await page.getByRole("dialog", { name: "Edit Testerly" }).getByRole("button", { name: "Remove household" }).click();
  await page.getByRole("dialog", { name: "Remove Testerly?" }).getByRole("button", { name: "Remove it" }).click();
  await expect(page.getByRole("region", { name: "Work", exact: true }).getByRole("button", { name: "Zainab Thistlewood" })).toBeVisible();
  await expect.poll(() => familyOf(page, "Zainab Thistlewood")).toEqual({ family: undefined, group: "Work" });
});

test("ticks outlast someone else's drag, a whole group ticked is not offered its own card, and removing the place filtered to shows everyone", async ({ page }) => {
  await openCards(page);
  await page.getByRole("button", { name: "Zainab Thistlewood", exact: true }).click();
  await drag(page, page.getByRole("button", { name: "Niamh MacIntyre", exact: true }), page.getByRole("region", { name: "School friends", exact: true }));
  await expect(page.getByRole("region", { name: "School friends", exact: true })).toContainText("Niamh MacIntyre");
  await expect(page.getByRole("button", { name: "Zainab Thistlewood", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Untick all" }).click();

  const work = page.getByRole("region", { name: "Work", exact: true });
  await work.getByRole("checkbox", { name: "Tick everyone in Work" }).check();
  await expect(page.getByRole("region", { name: "School friends", exact: true }).getByRole("button", { name: /^Put 10 here/ })).toBeVisible();
  await expect(work.getByRole("button", { name: /^Put/ })).toHaveCount(0);

  await page.getByText("Filter, group and columns").click();
  await page.getByRole("search").getByLabel("Group or household").selectOption({ label: "Work" });
  await page.getByRole("button", { name: "Edit Work" }).click();
  await page.getByRole("dialog", { name: "Edit Work" }).getByRole("button", { name: "Remove group" }).click();
  await page.getByRole("dialog", { name: "Remove Work?" }).getByRole("button", { name: "Remove it" }).click();
  await expect(work).toBeHidden();
  await expect(page.getByRole("button", { name: "Zainab Thistlewood", exact: true })).toBeVisible();
});

test("a household split across groups can be dragged out of them all", async ({ page }) => {
  await openCards(page);
  await makeFamily(page, "Testington");
  const card = page.getByRole("region", { name: "Testington", exact: true });
  const names = ["Zainab Thistlewood", "Niamh MacIntyre"];
  for (const name of names) await page.getByRole("button", { name, exact: true }).click();
  await card.getByRole("button", { name: /^Put 2 here/ }).click();
  for (const [name, group] of [["Zainab Thistlewood", "Work"], ["Niamh MacIntyre", "School friends"]]) {
    await card.getByRole("button", { name: name!, exact: true }).click();
    await page.getByLabel("Put them in a group").selectOption({ label: group! });
  }
  await expect.poll(() => familyOf(page, "Zainab Thistlewood")).toEqual({ family: "Testington", group: "Work" });
  // Fewer names on the board, so the card and where it is going are on screen together.
  await page.getByRole("searchbox").fill("Zainab Thistlewood");

  await drag(page, card.getByRole("heading").getByText("Testington", { exact: true }), page.getByRole("heading", { name: /^In no group or household/ }));
  for (const name of names) await expect.poll(() => familyOf(page, name)).toEqual({ family: "Testington", group: undefined });
});
