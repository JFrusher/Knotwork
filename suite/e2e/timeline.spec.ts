import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

const ceremony = async (page: Parameters<typeof storedDocument>[0]) => {
  const stored = await storedDocument(page);
  return {
    label: (stored.timeline.blocks as Array<{ id: string; label: string }>).find((block) => block.id === "blk-ceremony")!.label,
    // The resolved day other pages read, republished with the edit.
    published: (stored.day.blocks as Array<{ id: string; label: string }>).find((block) => block.id === "blk-ceremony")!.label,
  };
};

/*
 * Timeline keeps no copy: an edit is in the wedding as it is made, the
 * resolved day is republished with it, and the header's undo takes it back.
 */
test("a block renamed is stored at once, and the header's undo takes it back", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/timeline");
  await page.getByRole("button", { name: /^Ceremony \d/ }).click();
  await page.getByRole("textbox", { name: "Label" }).fill("Ceremony and vows");
  await expect.poll(() => ceremony(page)).toEqual({ label: "Ceremony and vows", published: "Ceremony and vows" });

  await page.getByRole("button", { name: "Undo changing a block" }).click();
  await expect.poll(() => ceremony(page)).toEqual({ label: "Ceremony", published: "Ceremony" });
  await expect(page.getByRole("textbox", { name: "Label" })).toHaveValue("Ceremony");
});

/*
 * Travel: the photographer finishes the ceremony in the Orangery at 14:15 and
 * is due at the confetti on the front steps at 14:15. Nothing is said until
 * somebody types how long that walk takes.
 */
test("a journey's time is checked once typed, and taken back by undo", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/timeline");
  const problems = page.locator('[data-tour="timeline.problems"]');
  const short =
    "Eleanor Vane Photography finishes Ceremony at 14:15 at Orangery, and is due at Confetti at 14:15 at Front steps, 5 minutes away: 5 minutes short.";
  await expect(problems).not.toContainText("minutes short");

  await page.getByRole("tab", { name: "Travel & tags" }).click();
  const minutes = page.getByRole("spinbutton", { name: "Minutes between Orangery and Front steps" });
  await minutes.fill("5");
  await minutes.press("Enter");

  await expect(problems.getByRole("button", { name: short })).toBeVisible();
  await expect
    .poll(async () => (await storedDocument(page)).timeline.travel)
    .toEqual([{ between: ["Orangery", "Front steps"], minutes: 5 }]);

  await page.getByRole("button", { name: "Undo a journey's time" }).click();
  await expect(problems).not.toContainText("minutes short");
  await expect(minutes).toHaveValue("");
});

test("the day downloads as a calendar, whole or one supplier's part of it", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/timeline");
  const summaries = (text: string) => text.split("\r\n").filter((line) => line.startsWith("SUMMARY:"));

  await page.getByRole("button", { name: "Export" }).click();
  const [whole] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download calendar" }).click()]);
  expect(whole.suggestedFilename()).toBe("alex-and-sam-the-day.ics");
  const day = readFileSync(await whole.path(), "utf8");
  expect(day).toContain("X-WR-CALNAME:Alex & Sam\r\n");
  // The venue's clock, on the wedding's own date.
  expect(day).toContain("SUMMARY:Ceremony\r\n");
  expect(day).toContain("DTSTART:20280601T133000\r\n");
  expect(summaries(day)).toHaveLength(27);

  await page.getByRole("combobox", { name: "Calendar for" }).selectOption({ label: "County Registrar" });
  const [one] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download calendar" }).click()]);
  expect(one.suggestedFilename()).toBe("alex-and-sam-county-registrar.ics");
  expect(summaries(readFileSync(await one.path(), "utf8"))).toEqual(["SUMMARY:Rings to the best man", "SUMMARY:Ceremony"]);
});

/*
 * The clocks. A new wedding's used to show British Summer Time as if chosen —
 * a fallback — and choosing it did nothing, since it was already "selected".
 */
test("clocks nobody has set say so, and choosing British Summer Time sets it", async ({ page }) => {
  await page.goto("/timeline");
  await page.getByRole("tab", { name: "Day" }).click();
  const clocks = page.getByRole("combobox", { name: "Clocks" });
  await expect(clocks.locator("option:checked")).toHaveText("Not set");
  await expect(page.getByText("Enter the venue's latitude and longitude to see sunset and golden hour.")).toBeVisible();

  await clocks.selectOption({ label: "UTC+1 (BST, CET)" });
  await expect.poll(async () => (await storedDocument(page)).event?.utcOffsetMin).toBe(60);
  // The place is entered, not guessed, either: every wedding was once London.
  await expect(page.getByText("Enter the venue's latitude and longitude to see sunset and golden hour.")).toBeVisible();
  await page.getByRole("spinbutton", { name: "Latitude" }).fill("55.9533");
  await page.getByRole("spinbutton", { name: "Latitude" }).press("Tab");
  await page.getByRole("spinbutton", { name: "Longitude" }).fill("-3.1883");
  await page.getByRole("spinbutton", { name: "Longitude" }).press("Tab");
  // Nor is the day: a sunset is for a date, and nobody has said which.
  await expect(page.getByText("Set the wedding's date to see sunset and golden hour.")).toBeVisible();
  await page.getByRole("link", { name: "Change names, date or venue" }).click();
  await page.locator('input[type="date"]').fill("2028-06-01");
  await page.locator('input[type="date"]').press("Tab");
  await expect.poll(async () => (await storedDocument(page)).event?.date).toBe("2028-06-01");
  await page.goto("/timeline");
  await page.getByRole("tab", { name: "Day" }).click();
  await expect(page.getByText(/^Sunset \d\d:\d\d/)).toBeVisible();

  // And taken out again: emptied, the place is unset, not put back.
  await page.getByRole("spinbutton", { name: "Latitude" }).fill("");
  await page.getByRole("spinbutton", { name: "Latitude" }).press("Tab");
  await expect(page.getByRole("spinbutton", { name: "Latitude" })).toHaveValue("");
  await expect(page.getByText("Enter the venue's latitude and longitude to see sunset and golden hour.")).toBeVisible();
});

test("picking a block on the canvas opens its editor, and the list finds blocks by name", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/timeline");
  await page.getByRole("tab", { name: "Day" }).click();
  await page.getByRole("button", { name: /^Ceremony \d/ }).click();
  await expect(page.getByRole("textbox", { name: "Label" })).toHaveValue("Ceremony");

  await page.getByRole("searchbox", { name: "Search blocks" }).fill("florist");
  await expect(page.getByRole("button", { name: /Florist install/ })).toHaveCount(2); // canvas and list
  await expect(page.getByRole("button", { name: /Getting ready/ })).toHaveCount(1); // canvas only
});

/*
 * Editing on the day itself: a name typed over the block, a bottom edge pulled
 * to change the length, an empty spot in a lane double-clicked to start one.
 */
const blockOf = async (page: Parameters<typeof storedDocument>[0], id: string) =>
  ((await storedDocument(page)).timeline.blocks as Array<{ id: string; label: string; durationMin: number }>).find(
    (block) => block.id === id,
  );

test("a block is renamed by double-click and lengthened by its bottom edge", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/timeline");
  await page.getByRole("button", { name: /^Ceremony \d/ }).dblclick();
  await page.getByRole("textbox", { name: "Block name" }).fill("Vows");
  await page.getByRole("textbox", { name: "Block name" }).press("Enter");
  await expect.poll(async () => (await blockOf(page, "blk-ceremony"))?.label).toBe("Vows");

  const edge = page.getByRole("button", { name: /^Vows \d/ }).locator("xpath=following-sibling::*[@title='Drag to change how long it runs']");
  const box = (await edge.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 2 + 26, { steps: 4 });
  await page.mouse.up();
  // 26px at the default zoom is 20 minutes: 45 becomes 65.
  await expect.poll(async () => (await blockOf(page, "blk-ceremony"))?.durationMin).toBe(65);
  await page.getByRole("button", { name: "Undo a block's length" }).click();
  await expect.poll(async () => (await blockOf(page, "blk-ceremony"))?.durationMin).toBe(45);
});

test("double-clicking an empty spot in a lane starts a named block there", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/timeline");
  const before = ((await storedDocument(page)).timeline.blocks as unknown[]).length;
  const lane = page.locator("[data-timeline] [class*=lane]").filter({ hasNot: page.locator("[class*=laneName]") }).nth(1);
  const box = (await lane.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + 60);
  await page.getByRole("textbox", { name: "Block name" }).fill("Cake tasting");
  await page.getByRole("textbox", { name: "Block name" }).press("Enter");
  await expect
    .poll(async () => ((await storedDocument(page)).timeline.blocks as Array<{ label: string }>).map((b) => b.label))
    .toContain("Cake tasting");
  expect(((await storedDocument(page)).timeline.blocks as unknown[]).length).toBe(before + 1);
});

test("a floating block dragged up past the one before it is pinned where it is dropped", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/timeline");
  const before = await blockOf(page, "blk-confetti");
  expect((before as { anchorMin?: number | null }).anchorMin ?? null).toBeNull();

  const box = (await page.getByRole("button", { name: /^Confetti/ }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 3 - 52, { steps: 6 });
  await page.mouse.up();
  // 52px at the default zoom is 40 minutes: it starts at 13:35, pinned, and the overlap is reported.
  await expect
    .poll(async () => (((await storedDocument(page)).timeline.blocks as Array<{ id: string; anchorMin: number | null }>).find((b) => b.id === "blk-confetti")?.anchorMin))
    .toBe(13 * 60 + 35);
  await expect(page.locator('[data-tour="timeline.problems"]')).toContainText("Confetti");
});
