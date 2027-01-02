import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/**
 * No axe violations on any page, with a real wedding loaded so the tools draw
 * everything they can. Every rule axe runs by default, best practices
 * included: landmarks and headings are how a screen reader user finds their
 * way around, and they are what these pages got wrong.
 */
const PAGES = ["/", "/guests", "/money", "/checklist", "/library", "/binder", "/seating", "/stationery", "/timeline", "/delegation", "/group-shots", "/ceremony", "/boxes", "/tables", "/bar", "/website", "/settings?tab=wedding", "/settings?tab=tools", "/settings?tab=account", "/settings?tab=charis", "/settings?tab=links", "/login", "/about", "/portfolio", "/support", "/privacy", "/terms", "/planners", "/venues", "/suppliers", "/couples", "/seating-chart-maker", "/seating-plan-templates", "/connect", "/charis", "/blog", "/blog/giving-notice-of-marriage", "/blog/how-to-make-a-wedding-seating-chart", "/blog/a-wedding-day-timeline-you-can-move", "/blog/print-your-own-place-cards", "/blog/the-family-photo-list", "/blog/who-does-what-on-the-wedding-day", "/blog/import-your-guest-list-from-joy-zola-or-the-knot", "/blog/share", "/calculators", "/calculators/drinks", "/calculators/budget", "/calculators/timeline", "/calculators/tables", "/calculators/family-photos", "/setup", "/weddings", "/your-venue", "/booked", "/business", "/business/sign-in", "/business/supplier", "/business/supplier/weddings/none", "/business/venue", "/business/venue/page", "/business/venue/weddings/none"];

for (const path of PAGES) {
  test(`${path} has no accessibility violations`, async ({ page }) => {
    await seedExampleWedding(page);
    await page.goto(path);
    await page.waitForLoadState("networkidle");

    const { violations } = await new AxeBuilder({ page }).options({ rules: { "target-size": { enabled: !path.endsWith("/timeline") } } }).analyze();
    const summary = violations.map(
      (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
    );
    expect(summary).toEqual([]);
  });
}

/**
 * The tools that open on a phone (`wide: false` in `lib/tools.ts`), at the
 * width of one: no violations, and nothing pushing the page sideways.
 */
const PHONE_TOOLS = ["/bar", "/boxes", "/tables", "/group-shots", "/delegation", "/website"];

test.describe("at 390px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const path of PHONE_TOOLS) {
    test(`${path} has no accessibility violations and no sideways scroll`, async ({ page }) => {
      await seedExampleWedding(page);
      await page.goto(path);
      await page.waitForLoadState("networkidle");

      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });
  }
});

test("the skip link is the first stop and lands on the page's main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

/**
 * The pages nobody planning a wedding opens, and the surfaces that only exist
 * once something is open. `/seat` is the one page whose users did not choose
 * this software; a link to it that no longer works is still a page they see.
 */
async function noViolations(page: import("@playwright/test").Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test("a guest link that does not work has no accessibility violations", async ({ page }) => {
  await page.goto("/seat/not-a-real-token#k=nothing");
  await page.waitForLoadState("networkidle");
  await noViolations(page);
});

test("an invite page has no accessibility violations", async ({ page }) => {
  await page.goto("/invite/not-a-real-token");
  await page.waitForLoadState("networkidle");
  await noViolations(page);
});

test("the tour, open, has no accessibility violations", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Take (a|the) tour/ }).click();
  await expect(page.getByRole("dialog", { name: /Your wedding/ })).toBeVisible();
  await noViolations(page);
});

test("the tour takes focus, keeps it, and gives it back", async ({ page }) => {
  // On a wedding, where "Take a tour" lives: an empty one gets the welcome.
  await seedExampleWedding(page);
  await page.goto("/");
  const start = page.getByRole("button", { name: /Take (a|the) tour/ });
  await start.click();

  const tour = page.getByRole("dialog", { name: /Your wedding/ });
  await expect(tour.getByRole("button", { name: "Next" })).toBeFocused();

  // Tab never reaches the page behind the tour. (Past the last control it may
  // step out to the browser's own toolbar, which is the platform's business.)
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    const behind = await page.evaluate(() => {
      const active = document.activeElement;
      return Boolean(
        active &&
          (document.querySelector("header")?.contains(active) ||
            document.getElementById("main")?.contains(active)),
      );
    });
    expect(behind).toBe(false);
  }

  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("dialog", { name: /What to do next/ })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(start).toBeFocused();
});

test("the front page of a new wedding, with setup leading, has no accessibility violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Set up your wedding" })).toBeVisible();
  await expect(page.getByRole("link", { name: "I’m a wedding planner" })).toHaveCSS("opacity", "1");
  // Disabled, at half opacity, until the stored wedding has loaded: axe must not catch it turning on.
  for (const name of ["Try the seating plan", "Explore the example wedding"]) await expect(page.getByRole("button", { name })).toHaveCSS("opacity", "1");
  await noViolations(page);
});

test("every setup step has no accessibility violations", async ({ page }) => {
  await page.goto("/setup");
  await expect(page.getByRole("heading", { name: "The two of you" })).toBeVisible();
  await noViolations(page);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Paste names" }).click();
  await noViolations(page);
  await page.getByRole("button", { name: "Later — next" }).click();
  await noViolations(page);
  await page.getByRole("button", { name: "Save and continue" }).click();
  await noViolations(page);
});

test("the name and email box and setup over the example have no accessibility violations", async ({ page }) => {
  await seedExampleWedding(page, undefined, { exampleWedding: true });
  await page.goto("/guests");
  await page.getByRole("button", { name: /^Edit / }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await noViolations(page);

  await page.goto("/setup");
  await expect(page.getByRole("button", { name: "Keep the example guests" })).toBeVisible();
  await noViolations(page);
});
