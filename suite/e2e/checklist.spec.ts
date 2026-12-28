import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { seedExampleWedding, storedDocument } from "./wedding";

/*
 * The Checklist is the crew's jobs with no block: what to have done before the
 * day. A task is added, dated, ticked off; and a task nobody is named on is
 * the couple's own — not a gap Delegation or What is left should call out.
 */
test("a task is added, dated and ticked off, and Delegation still counts only the day's jobs", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/checklist");

  await page.getByRole("button", { name: "Add a task" }).press("Enter");
  const add = page.getByRole("form", { name: "Add a task" });
  await add.getByLabel("Task").fill("Book the cake tasting");
  await add.getByLabel("Done by").fill("2028-02-01");
  await add.getByRole("button", { name: "Add" }).click();

  const later = page.getByRole("region", { name: "Later" });
  await expect(later.getByRole("button", { name: /^Book the cake tasting/ })).toBeVisible();
  // Ticked, it moves to Done — so a click, not a check that waits on the row it left.
  await later.getByRole("checkbox", { name: "Book the cake tasting: done" }).click();
  await expect(later.getByRole("checkbox", { name: "Book the cake tasting: done" })).toHaveCount(0);
  await page.getByText("Done (8)").click();
  await expect(page.getByRole("checkbox", { name: "Book the cake tasting: done" })).toBeChecked();

  await page.getByRole("navigation", { name: "Tools" }).getByRole("link", { name: "Delegation" }).click();
  await expect(page.getByText("9 jobs, all covered")).toBeVisible();
});

test("a task is given to someone on the Checklist, by keyboard, and Delegation shows only the day", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/checklist");

  const row = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: "Set the budget: done" }) });
  // The example has it done, so it is folded away under Done.
  await page.getByText(/^Done \(/).click();
  const line = row.getByRole("button", { name: /^Set the budget/ });
  await line.press("Enter");
  await row.getByRole("checkbox", { name: "Ines Ashdown" }).focus();
  await page.keyboard.press("Space");
  await expect(line).toContainText("Ines Ashdown");
  await expect
    .poll(async () => ((await storedDocument(page)).crew.jobs as Array<{ label: string; personIds: string[] }>).find((job) => job.label === "Set the budget")?.personIds)
    .toEqual(["p_ex00q"]);

  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);

  await page.goto("/delegation");
  await expect(page.getByRole("button", { name: /^Bring the rings/ })).toBeVisible();
  await expect(page.getByText("Set the budget")).toHaveCount(0);
});

test("the usual tasks come dated back from the day, and only once", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/checklist");
  // The example already has them all.
  await expect(page.getByRole("button", { name: "Add the usual tasks" })).toHaveCount(0);

  await page.getByRole("button", { name: /^Order the cake(?!:)/ }).click();
  await page.getByRole("button", { name: "Remove “Order the cake”" }).click();
  await page.getByRole("button", { name: "Add the usual tasks" }).click();
  await expect(page.getByRole("checkbox", { name: "Order the cake: done" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Order the cake(?!:)/ })).toContainText("By 2 February 2028");
});

test("the Bar's shopping is on the Checklist, dated back from the day, and ticks off", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/checklist");
  const bar = page.getByRole("region", { name: "From the Bar" });
  await expect(bar.getByRole("listitem").first()).toContainText("Buy the Fizz, White wine and Red wine from the wine merchant");
  await expect(bar.getByRole("listitem").first()).toContainText("By 18 May 2028");
  await expect(bar.getByRole("listitem").last()).toContainText("Collect the ice");
  await bar.getByRole("checkbox", { name: "Collect the ice: done" }).check();
  // Away and back, as a person would go: the tick is in the wedding, not the page.
  const tools = page.getByRole("navigation", { name: "Tools" });
  await tools.getByRole("button", { name: "All tools" }).click();
  await tools.getByRole("link", { name: "Bar" }).last().click();
  await tools.getByRole("button", { name: "All tools" }).click();
  await tools.getByRole("link", { name: "Checklist" }).last().click();
  await expect(page.getByRole("region", { name: "From the Bar" }).getByRole("checkbox", { name: "Collect the ice: done" })).toBeChecked();
});

test("a task has something attached from the Checklist, by keyboard", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/checklist");
  await page.getByText(/^Done \(/).click();
  const row = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: "Set the budget: done" }) });

  await row.getByRole("button", { name: /^Set the budget/ }).press("Enter");
  const add = row.getByRole("button", { name: "+ anything else" });
  await add.press("Enter");
  await row.getByRole("textbox", { name: "Find something for “Also”" }).fill("the blue folder");
  await row.getByRole("button", { name: "Use “the blue folder” as written" }).press("Enter");

  await expect(row.getByRole("button", { name: "Unlink the blue folder" })).toBeVisible();
  await expect(add).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("a year typed into an open task's date is kept, and the task stays open where it moves to", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/checklist");
  const row = page.getByRole("listitem").filter({ has: page.getByRole("checkbox", { name: "Book the band or DJ: done" }) });
  const line = row.getByRole("button", { name: /^Book the band or DJ/ });
  await line.press("Enter");
  const date = row.getByLabel("Book the band or DJ: done by");
  await date.focus();
  // Past month and day, to the year.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("2029");
  await page.keyboard.press("Enter");
  await expect(date).toHaveValue("2029-11-04");
  await expect(line).toHaveAttribute("aria-expanded", "true");
});
