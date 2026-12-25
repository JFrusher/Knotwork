import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/*
 * The one page guests use. The link is sealed here the way the app seals it
 * — AES-GCM, the key in the fragment — and served where the app now serves
 * it, so this is what a guest's phone does with a real link.
 */
/** Seals a snapshot as the app does and serves it at a token, returning the link. */
async function serve(page: Page, snapshot: Record<string, unknown>): Promise<string> {
  const token = "0123456789abcdef0123456789abcdef";
  await page.goto("/support");
  const { key, sealed } = await page.evaluate(async (snapshot) => {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
    const cryptoKey = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, new TextEncoder().encode(JSON.stringify(snapshot))),
    );
    return {
      key: b64(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
      sealed: { ciphertext: b64(ciphertext), iv: b64(iv) },
    };
  }, snapshot);
  await page.route(`**/api/share/${token}`, (route) => route.fulfill({ json: sealed }));
  return `/seat/${token}#k=${key}`;
}

const SNAPSHOT = {
  coupleNames: "Alex & Sam",
  venueName: "The Old Granary",
  date: "2028-06-01",
  guests: [{ name: "Ann Lee", table: "Table 4", seat: null }],
  tables: null,
  publishedAt: new Date().toISOString(),
};

// Published before a link could carry the order of service: it has none, and says only what it holds.
test("a guest opens their link and finds their table", async ({ page }) => {
  await page.goto(await serve(page, SNAPSHOT));
  await expect(page.getByRole("heading", { name: "Alex & Sam" })).toBeVisible();
  // The box's edge stands out from the page by the 3:1 WCAG 1.4.11 asks.
  expect(await page.getByRole("textbox", { name: "Your name" }).evaluate((input) => {
    const paint = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const light = (...colours: string[]) => {
      for (const colour of colours) {
        paint.fillStyle = colour;
        paint.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = [...paint.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05;
    };
    const page = getComputedStyle(document.body).backgroundColor;
    return light(page) / light(page, getComputedStyle(input.parentElement!).borderTopColor);
  })).toBeGreaterThanOrEqual(3);
  await page.getByRole("textbox", { name: "Your name" }).fill("ann");
  // Said aloud as it appears, without the guest leaving the box.
  await expect(page.locator("[aria-live=polite]")).toContainText("Table 4");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(page.getByRole("heading", { name: "The ceremony" })).toHaveCount(0);
  await expect(page.getByText("This page holds names and table numbers, and nothing else.")).toBeVisible();
});

test("a guest follows the order of service on their phone, when the couple shares it", async ({ page }) => {
  const ceremony = [
    { title: "Sonnet 116", author: "William Shakespeare", note: "", people: ["Jonty Oyelaran"], music: [], lines: [], passages: [{ text: "Let me not to the marriage of true minds", layout: "poem" }] },
    { title: "The vows", author: "", note: "Please stand", people: [], music: [], lines: [], passages: [{ text: "Will you?\nAll: We will.", layout: "responses" }] },
  ];
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(await serve(page, { ...SNAPSHOT, ceremony }));
  const order = page.getByRole("region", { name: "The ceremony" });
  await expect(order.getByRole("heading", { name: "Sonnet 116" })).toBeVisible();
  await expect(order.getByText("Let me not to the marriage of true minds")).toBeVisible();
  await expect(order.getByText("Please stand")).toBeVisible();
  await expect(order.getByText("All: We will.")).toHaveClass(/font-semibold/);
  await expect(page.getByText("This page holds names and table numbers and the order of service, and nothing else.")).toBeVisible();
});

test("a link that has been taken down says so", async ({ page }) => {
  await page.route("**/api/share/*", (route) => route.fulfill({ status: 404, json: { error: "This link is not live." } }));
  await page.goto("/seat/0123456789abcdef0123456789abcdef#k=anything");
  await expect(page.getByText("This link is not live. Ask the couple for a new one.")).toBeVisible();
});

// A real room repeats labels down its rows; only the guest's own table, and seat, may light up.
test("a guest sees their own table and seat on the plan when tables share a label", async ({ page }) => {
  const tables = [0, 1, 2].map((i) => ({ id: `t${i}`, label: "Table 1", x: 200 * i, y: 0, type: "rect", capacity: 10, rotation: 0 }));
  const guests = [{ name: "Ann Lee", table: "Table 1", tableId: "t1", seat: 3 }];
  await page.goto(await serve(page, { ...SNAPSHOT, guests, tables, room: { pixelsPerUnit: 0.7, animate: true, markSeat: true, spaces: [], zones: [] } }));
  await page.getByRole("textbox", { name: "Your name" }).fill("ann");
  await expect(page.getByRole("img", { name: "The room. Table 1, seat 3 is highlighted." })).toBeVisible();
  await expect(page.getByText("Table 1, seat 3", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Show the whole room" })).toBeVisible();
});

// Published before the room carried its chair layout: tables only, never chairs or a seat pin the couple did not make.
test("a link without the chair layout shows the table but invents no seats", async ({ page }) => {
  const tables = [{ id: "t0", label: "Table 1", x: 0, y: 0, type: "rect", capacity: 33, rotation: 0 }];
  const guests = [{ name: "Ann Lee", table: "Table 1", seat: 32 }];
  await page.goto(await serve(page, { ...SNAPSHOT, guests, tables }));
  await page.getByRole("textbox", { name: "Your name" }).fill("ann");
  await expect(page.getByRole("img", { name: "The room. Table 1 is highlighted." })).toBeVisible();
  await expect(page.getByRole("img", { name: /The room/ }).locator("circle")).toHaveCount(0);
});

test("a link opened once still finds the seat with no signal", async ({ page, context }) => {
  await page.goto(await serve(page, SNAPSHOT));
  await expect(page.getByRole("heading", { name: "Alex & Sam" })).toBeVisible();
  // The worker has been handed the page's files once it controls the page.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => (await (await caches.open("binder-v1")).keys()).some((r) => new URL(r.url).pathname.startsWith("/seat/")))).toBe(true);
  await page.unrouteAll();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("textbox", { name: "Your name" }).fill("ann");
  await expect(page.getByText("Table 4")).toBeVisible();
});
