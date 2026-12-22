import { expect, test } from "@playwright/test";
import { storedDocument } from "./wedding";

/*
 * The calculators are the real tools in a lighter frame: what a visitor works
 * out is already their wedding, saved in this browser, with the way on into
 * the whole planner.
 */
const row = (page: Parameters<typeof storedDocument>[0], drink: string) =>
  page.getByRole("table", { name: "What to buy" }).getByRole("row").filter({ has: page.getByRole("cell", { name: drink, exact: true }) });

test("the drinks calculator is the Bar, and what is typed is kept as the wedding's", async ({ page }) => {
  await page.goto("/calculators/drinks");
  await expect(page.getByRole("heading", { level: 1, name: "Wedding drinks calculator" })).toBeVisible();

  const coming = page.getByRole("spinbutton", { name: "How many are coming" });
  await coming.fill("50");
  await coming.press("Enter");
  await expect(row(page, "Fizz")).toContainText("24 bottles4 cases of 6");
  await expect(page.getByText("Everything here is saved as your wedding, in this browser.")).toBeVisible();
  await expect.poll(async () => (await storedDocument(page)).bar?.people).toBe(50);

  await page.getByRole("link", { name: "How the numbers are worked out" }).click();
  await expect(page).toHaveURL(/\/blog\/how-much-drink-for-a-uk-wedding$/);
});

test("the budget starter splits the total into Money's plan and puts Money in the planner", async ({ page }) => {
  await page.goto("/calculators/budget");
  await page.getByRole("spinbutton", { name: "Your total budget" }).fill("30000");
  await page.getByRole("button", { name: "Split it the usual way" }).click();

  await expect(page.getByRole("textbox", { name: "What it is for" }).first()).toHaveValue("Venue and catering");
  await expect(page.getByText("Planned £30,000, £0 of the budget not yet planned.")).toBeVisible();
  await expect.poll(async () => (await storedDocument(page)).tools?.shown).toContain("money");

  await page.getByRole("link", { name: "Open the full planner" }).click();
  await expect(page.getByRole("navigation", { name: "Tools" }).getByRole("link", { name: "Money" })).toBeVisible();
});

test("are in the sitemap", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const slug of ["drinks", "budget", "tables", "timeline", "family-photos"]) expect(sitemap).toContain(`/calculators/${slug}</loc>`);
});
