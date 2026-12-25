import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

test("a shared surname is asked about, and yes makes a household, by keyboard", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/guests");
  for (const first of ["Ada", "Bob"]) {
    await page.getByRole("button", { name: "Add guest" }).click();
    const box = page.getByRole("dialog", { name: "Add a guest" });
    await box.getByLabel("First name").fill(first);
    await box.getByLabel("Last name").fill("Testington");
    await box.getByRole("button", { name: "Add and next" }).click();
    await box.getByRole("button", { name: "Done" }).click();
  }
  const asked = page.getByRole("region", { name: "A question about your guests" });
  await expect(asked).toContainText("Should these get one invitation?");
  // The question only: a11y.spec checks the whole page, and doing that here took most of the 30 seconds.
  expect((await new AxeBuilder({ page }).include('[aria-label="A question about your guests"]').analyze()).violations).toEqual([]);
  // The example wedding may have surnames of its own to ask about first.
  for (let i = 0; i < 30 && !(await asked.innerText()).includes("Testington"); i++) await asked.getByRole("button", { name: "No, separately" }).click();
  await asked.getByRole("button", { name: "Yes, together" }).press("Enter");
  await expect(asked.getByRole("status")).toContainText("That is a household");
  await expect
    .poll(async () => Object.values((await storedDocument(page)).seating.families as Record<string, { name: string; memberIds: string[] }>).find((f) => f.name === "Testington")?.memberIds.length)
    .toBe(2);
});
