import { expect, test, type Page } from "@playwright/test";

/* What a search engine or a link preview reads off each page. */
const meta = (page: Page, selector: string) => page.locator(selector).first().getAttribute("content");

test("every page in the sitemap can be indexed, and its link preview names that page", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const paths = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => new URL(url!).pathname);
  expect(paths.length).toBeGreaterThan(10);
  for (const path of paths) {
    await page.goto(path);
    const title = await page.title();
    const description = await meta(page, 'meta[name="description"]');
    expect(await page.locator('meta[name="robots"][content*="noindex"]').count(), path).toBe(0);
    for (const tag of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
      expect(title, `${path} ${tag}`).toContain(await meta(page, tag));
    }
    for (const tag of ['meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      expect(await meta(page, tag), `${path} ${tag}`).toBe(description);
    }
    expect(await meta(page, 'meta[property="og:site_name"]'), path).toBe("Knotwork");
    expect(title, path).not.toMatch(/Knotwork · Knotwork$/);
  }
});

test("the planner's own screens and private links are kept out of search", async ({ request }) => {
  // The served HTML, not the rendered page: /open sends a browser straight on elsewhere.
  for (const path of ["/guests", "/seating", "/settings", "/login", "/setup", "/binder", "/invite/nobody", "/open/nothing"]) {
    expect(await (await request.get(path)).text(), path).toMatch(/<meta name="robots" content="noindex/);
  }
});

test("a calculator page has one first-level heading", async ({ page }) => {
  for (const path of ["/calculators/tables", "/calculators/timeline"]) {
    await page.goto(path);
    await expect(page.getByText("saved as your wedding").first(), path).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveCount(1);
  }
});

test("the seating chart maker and each calculator's guide are linked, not only listed in the sitemap", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Seating chart maker" })).toHaveAttribute("href", "/seating-chart-maker");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Printable templates" })).toHaveAttribute("href", "/seating-plan-templates");
  for (const [calculator, guide] of [
    ["tables", "how-many-tables-for-a-wedding"],
    ["timeline", "a-wedding-day-timeline-you-can-move"],
    ["family-photos", "the-family-photo-list"],
    ["drinks", "how-much-drink-for-a-uk-wedding"],
  ]) {
    await page.goto(`/calculators/${calculator}`);
    await expect(page.locator(`main a[href="/blog/${guide}"]`), calculator).toBeVisible();
  }
});

test("every template offered for download is there", async ({ page, request }) => {
  await page.goto("/seating-plan-templates");
  const files = await page.locator("main a[download]").evaluateAll((links) => links.map((link) => link.getAttribute("href")!));
  expect(files).toHaveLength(4);
  for (const file of files) expect((await request.get(file)).status(), file).toBe(200);
});
