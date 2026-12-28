import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const OLD = "https://knotwork-suite.vercel.app";
const NEW = "https://knotwork.frusher.co.uk";
// A static file, so a browser can be given storage without the app running.
const STATIC = "/google18655647cfd74e75.html";

/** The local build, answering under both real names. */
async function serveAs(page: Page) {
  for (const origin of [OLD, NEW]) {
    await page.route(`${origin}/**`, async (route) => {
      const url = route.request().url().replace(origin, "http://localhost:3100");
      await route.fulfill({ response: await route.fetch({ url }) });
    });
  }
}

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("an old link with nothing saved goes to the same page at the new address", async ({ page }) => {
  await serveAs(page);
  await page.goto(`${OLD}/calculators?from=old#top`);
  await page.waitForURL(`${NEW}/calculators?from=old#top`);
});

test("a browser that holds something stays, and is shown the way across", async ({ page }) => {
  await serveAs(page);
  await page.goto(`${OLD}${STATIC}`);
  await page.evaluate(
    () =>
      new Promise<void>((done, failed) => {
        const open = indexedDB.open("keyval-store");
        open.onupgradeneeded = () => open.result.createObjectStore("keyval");
        open.onsuccess = () => {
          const transaction = open.result.transaction("keyval", "readwrite");
          transaction.objectStore("keyval").put("kept", "something");
          transaction.oncomplete = () => done();
          transaction.onerror = () => failed(transaction.error);
        };
      }),
  );
  await page.goto(`${OLD}/guests`);
  const notice = page.getByRole("region", { name: "Knotwork has moved" });
  await expect(notice.getByRole("link", { name: "Go to the new address" })).toHaveAttribute("href", `${NEW}/settings?tab=account`);
  const download = page.waitForEvent("download");
  await notice.getByRole("button", { name: "Save my wedding file" }).click();
  expect((await download).suggestedFilename()).toContain(".json");
  expect((await new AxeBuilder({ page }).include("#main section").analyze()).violations).toEqual([]);
  expect(page.url()).toBe(`${OLD}/guests`);
});

test("a guest whose reply is remembered only by this browser stays", async ({ page }) => {
  await serveAs(page);
  await page.goto(`${OLD}${STATIC}`);
  await page.evaluate(() => localStorage.setItem("knotwork.rsvp.made-up.me", "kept"));
  await page.goto(`${OLD}/calculators`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // The redirect reads storage first, so give it its turn before looking.
  await page.waitForLoadState("networkidle");
  expect(page.url()).toBe(`${OLD}/calculators`);
});

test("the current address has no notice", async ({ page }) => {
  await page.goto("/guests");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Knotwork has moved" })).toHaveCount(0);
});

test("an old front page or tool with nothing saved goes across too", async ({ page }) => {
  await serveAs(page);
  for (const path of ["/", "/guests"]) {
    await page.goto(`${OLD}${path}`);
    await page.waitForURL(`${NEW}${path}`);
  }
});
