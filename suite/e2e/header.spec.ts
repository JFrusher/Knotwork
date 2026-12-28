import { expect, test } from "@playwright/test";
import { TOOLS } from "../lib/tools";
import { seedExampleWedding } from "./wedding";

/*
 * At 1024px, the narrowest width the tools support, Timeline's zoom, Fit day
 * and Present, and Delegation's "Unassigned only", once sat scrolled out of
 * sight inside the header's tool area. Every control a tool puts in the header
 * must be where it can be seen.
 */
test.describe("at 1024px", () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  // The Binder is a page for a phone, outside the planning app's header.
  for (const tool of TOOLS.filter((candidate) => candidate.id !== "binder")) {
    test(`${tool.name}'s own controls are all in view`, async ({ page }) => {
      await seedExampleWedding(page);
      await page.goto(tool.href);
      // The tool on screen, which is when it has put its controls up.
      await expect(page.locator("main [data-tour]").first()).toBeVisible();
      const area = page.locator('[data-chrome-slot="tool-actions"]').locator("..");

      const outside = await area.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return [...element.querySelectorAll("button, select, input")]
          .filter((control) => {
            const r = control.getBoundingClientRect();
            return r.width > 0 && (r.left < box.left - 1 || r.right > box.right + 1);
          })
          .map((control) => control.getAttribute("aria-label") || control.textContent?.trim());
      });
      expect(outside).toEqual([]);
    });
  }
});

test("the front page leads with the one thing to do next", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/");

  const next = page.getByRole("region", { name: "Next" });
  await expect(next.getByRole("link")).toHaveText(/3 guests have no table yet\.\s*Seat them/);
  await next.getByRole("link").click();
  await expect(page).toHaveURL(/\/seating$/);

  await page.goBack();
  const areas = page.getByRole("region", { name: "Where things stand" });
  await expect(areas.getByRole("link", { name: /Seating\s*97 of 100 seated/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Also left" })).toContainText("2 suppliers have not confirmed yet.");
});

// One press, not two: the name used to open a menu whose one entry was Overview.
test("pressing the wedding's name opens Overview", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/seating");
  await page.getByRole("banner").getByRole("link", { name: "Alex & Sam, Overview" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("region", { name: "Where things stand" })).toBeVisible();
});

/*
 * On a phone the tabs once showed two and a half of themselves with nothing to
 * say there were more; a list behind one button names them all. And the front page's one loud next step opened a tool that only
 * said it needed a wider screen; Seating has a phone view now.
 */
test.describe("at 390px", () => {
  // A tool still behind its switch is named only once a wedding adds it.
  const NAMED = TOOLS.filter((tool) => !tool.preview);


  test.use({ viewport: { width: 390, height: 844 } });

  test("every tool is named in one list, with every tool added", async ({ page }) => {
    await seedExampleWedding(page);
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Tools" });
    await nav.getByRole("button", { name: "All tools" }).click();
    await expect(nav.getByRole("link")).toHaveCount(NAMED.length + 2);
    for (const tool of NAMED) await expect(nav.getByRole("link", { name: tool.name })).toBeInViewport();
  });

  test("the list stays on the screen beside a long couple name", async ({ page }) => {
    await seedExampleWedding(page, undefined, { event: { coupleNames: "Christopher-James & Anastasia-Louise", date: "2028-06-10" } });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Tools" });
    await nav.getByRole("button", { name: "All tools" }).click();
    for (const link of await nav.getByRole("link").all()) await expect(link).toBeInViewport({ ratio: 1 });
  });

  test("a next step in Seating opens its phone view, where the guests can be seated", async ({ page }) => {
    await seedExampleWedding(page);
    await page.goto("/");
    const next = page.getByRole("region", { name: "Next" });
    await expect(next).toContainText("3 guests have no table yet.");
    await next.getByRole("link").click();
    await expect(page.getByRole("heading", { name: "Still to seat · 3" })).toBeVisible();
  });
});
