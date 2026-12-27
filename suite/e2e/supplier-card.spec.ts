import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedDocument } from "./wedding";

/* A supplier makes a card, and a couple adds it from its link. */
const TOKEN = "0123456789abcdef0123456789abcdef";
const CARD = { name: "Petal & Co", work: "Florist", phone: "01632 960001", email: "hello@petal.example", website: "https://petal.example", needs: "A table by the door" };

test("a couple adds a supplier's card to their wedding, from the keyboard", async ({ page }) => {
  await seedExampleWedding(page);
  await page.route(`**/api/suppliers/card/${TOKEN}`, (route) => route.fulfill({ json: { card: CARD } }));
  await page.goto(`/supplier/card/${TOKEN}`);
  await expect(page.getByRole("heading", { level: 1, name: "Petal & Co" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByRole("link", { name: "Add them to my wedding" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add to my suppliers" }).focus();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press("Enter");

  const teams = async () => ((await storedDocument(page))["crew"] as { teams: Array<{ name: string }> }).teams.map((team) => team.name);
  await expect.poll(teams).toContain("Petal & Co");
});

test("a supplier publishes a card and gets its link", async ({ page }) => {
  await page.route("**/api/suppliers/card", (route) =>
    route.fulfill({ json: route.request().method() === "PUT" ? { token: TOKEN } : { card: null, counts: { opened: 0, used: 0 } } }),
  );
  await page.goto("/supplier/card");
  await page.getByLabel("Business name").fill("Petal & Co");
  await page.getByRole("button", { name: "Publish the card" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Link for couples")).toHaveValue(new RegExp(`/supplier/card/${TOKEN}$`));
  await expect(page.getByText("In the last 30 days: opened 0 times, added to a wedding 0 times. We do not record who.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Take it down" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Take your card down?" })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
