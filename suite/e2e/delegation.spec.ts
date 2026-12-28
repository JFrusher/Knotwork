import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

const onRings = async (page: Parameters<typeof storedDocument>[0]) =>
  ((await storedDocument(page)).crew.jobs as Array<{ id: string; personIds: string[] }>).find((job) => job.id === "job_ex00x")!
    .personIds;

/*
 * Delegation keeps no copy: an edit is in the wedding as it is made, and the
 * header's undo — the wedding's one history — takes it back.
 */
test("someone put on a job is stored at once, and the header's undo takes it back", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/delegation");
  await page.getByRole("button", { name: /^Bring the rings/ }).click();
  await page.getByTitle("Put Ines Ashdown on Bring the rings").click();
  await expect.poll(() => onRings(page)).toEqual(["p_ex00p", "p_ex00q"]);

  await page.getByRole("button", { name: "Undo who is on a job" }).click();
  await expect.poll(() => onRings(page)).toEqual(["p_ex00p"]);
  // Still on the job it was working on: nothing was remounted.
  await expect(page.getByRole("textbox", { name: "Job", exact: true })).toHaveValue("Bring the rings");
});

test("a box, a chair and a web address are attached to a job by keyboard, and the box lists it", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/delegation");
  await page.getByRole("button", { name: /^Bring the rings/ }).click();

  await page.getByRole("button", { name: "+ thing" }).press("Enter");
  await page.getByRole("textbox", { name: "Find something for “With”" }).fill("rings and the paperwork");
  await page.getByRole("button", { name: /^Box 1, The rings and the paperwork/ }).press("Enter");
  await page.getByRole("button", { name: "+ chair or spot" }).press("Enter");
  await page.getByRole("textbox", { name: "Find something for “Next to”" }).fill("chair");
  await page.getByRole("button", { name: /’s chair/ }).first().press("Enter");

  await page.getByRole("button", { name: "+ anything else" }).press("Enter");
  await page.getByRole("textbox", { name: "Find something for “Also”" }).fill("https://example.com/rings");
  await page.getByRole("button", { name: /^Use “https/ }).press("Enter");

  await expect(page.getByRole("link", { name: "https://example.com/rings" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Unlink Box 1/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Bring the rings/ })).toContainText("With Box 1");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.goto("/boxes");
  await page.getByRole("button", { name: /^1\. The rings/ }).click();
  await expect(page.getByRole("link", { name: "Bring the rings" })).toBeVisible();
});

test("a note on a supplier is typed by keyboard and kept", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/delegation");
  const contact = page.locator("details").filter({ hasText: "Contact" }).first();
  if ((await contact.getAttribute("open")) === null) await contact.locator("summary").press("Enter");
  // Nothing else holding it open: only the note does, so emptying it is the real test.
  await contact.getByLabel("Phone").fill("");
  await contact.getByLabel("Confirmed").fill("");
  await expect(contact).not.toHaveAttribute("open");
  await contact.locator("summary").press("Enter");
  await contact.getByLabel("Notes").fill("Needs power.");

  await expect.poll(async () => ((await storedDocument(page)).crew.teams as Array<{ notes: string }>)[0]!.notes).toBe("Needs power.");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await contact.getByLabel("Notes").fill("");
  await expect(contact.getByLabel("Notes")).toBeVisible();
});

test("on a phone only the parts with jobs show, until the whole day is asked for by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page);
  await page.goto("/delegation");
  const empty = page.getByText("No jobs", { exact: true }).first();
  await expect(page.getByRole("button", { name: /^Bring the rings/ })).toBeVisible();
  await expect(empty).toBeHidden();
  await page.getByRole("button", { name: /^Show the whole day/ }).press("Enter");
  await expect(empty).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("on a phone the first job put on an empty day leaves the other parts showing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page, undefined, { crew: { jobs: [], people: [], teams: [] } });
  await page.goto("/delegation");
  const empty = page.getByText("No jobs", { exact: true });
  await expect(empty.last()).toBeVisible();
  await page.getByRole("button", { name: "+ Job" }).first().press("Enter");
  await expect(empty.last()).toBeVisible();
});
