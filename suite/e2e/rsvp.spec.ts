import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/*
 * What a guest's RSVP link does on a phone. The form is sealed here the way
 * the app seals it — AES-GCM, the key in the fragment — and served where the
 * app serves it; the answer is caught on its way out, to show it leaves
 * sealed and carries no name in the open.
 */
test.use({ viewport: { width: 390, height: 844 } });

const TOKEN = "0123456789abcdef0123456789abcdef";
const API = `**/api/rsvp/${TOKEN}`;

async function aSealedForm(page: Page) {
  await page.goto("/support");
  const { key, sealed } = await page.evaluate(async () => {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
    const cryptoKey = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const form = {
      v: 1, linkId: "l", names: "Alex & Sam", date: "2028-06-01", venue: "The Old Granary", intro: "We cannot wait to celebrate with you.",
      mode: "named", fields: { diet: true, message: true, cantSay: true, address: true }, plusOnes: { allowed: 1 }, adultsOnly: false,
      closesAt: null, acceptsLate: false,
      people: [{ name: "Rafferty Sørensen", key: "aaaaaaaaaaaaaaaaaaaaaa" }, { name: "Eleanor Vane", key: "bbbbbbbbbbbbbbbbbbbbbb" }, { name: "Ada Example", key: "cccccccccccccccccccccc", household: "f1" }, { name: "Bo Example", key: "dddddddddddddddddddddd", household: "f1" }],
    };
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, new TextEncoder().encode(JSON.stringify(form))));
    return {
      key: b64(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
      sealed: { ciphertext: b64(ciphertext), iv: b64(iv) },
    };
  });
  return { key, sealed };
}

test("a guest finds their name, answers, and what is sent is sealed", async ({ page }) => {
  const { key, sealed } = await aSealedForm(page);
  let sent: { responseKey: string; ciphertext: string; iv: string } | null = null;
  await page.route(API, async (route) => {
    if (route.request().method() === "POST") {
      sent = route.request().postDataJSON();
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ json: { ...sealed, publishedAt: "2026-10-07T12:00:00Z", closed: false } });
  });
  await page.goto(`/rsvp/${TOKEN}#k=${key}`);

  await expect(page.getByRole("heading", { name: "Alex & Sam" })).toBeVisible();
  await expect(page.getByText("We cannot wait to celebrate with you.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.getByLabel("Start typing your name").fill("Raff");
  // A screen reader hears that the search found someone, and follows the guest to what replaced it.
  await expect(page.getByRole("status")).toHaveText("1 name found");
  await page.getByRole("button", { name: "Rafferty Sørensen" }).click();
  await expect(page.locator(":focus")).toContainText("Answering as");
  await page.getByLabel("Yes, I will be there").check();
  await page.getByLabel(/what you eat/).fill("Vegetarian");
  await page.getByLabel("Your postal address").fill("14 Mill Lane");
  await page.getByRole("button", { name: "Add a guest" }).click();
  await page.getByLabel("Their name").fill("Sam Guest");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  // Not before a person could have filled it in.
  await page.waitForTimeout(2600);
  await page.getByRole("button", { name: "Send my answer" }).click();
  await expect(page.getByRole("heading", { name: "Thank you, Rafferty Sørensen" })).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  expect(sent).not.toBeNull();
  expect(sent!.responseKey).toBe("aaaaaaaaaaaaaaaaaaaaaa");
  expect(JSON.stringify(sent)).not.toMatch(/Rafferty|Vegetarian|Sam Guest|Mill Lane/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("a household answers on one screen from the keyboard, and sees it on coming back", async ({ page }) => {
  const { key, sealed } = await aSealedForm(page);
  let sent = 0;
  await page.route(API, async (route) => {
    if (route.request().method() === "POST") {
      sent += 1;
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ json: { ...sealed, publishedAt: "2026-10-07T12:00:00Z", closed: false } });
  });
  await page.goto(`/rsvp/${TOKEN}#k=${key}&h=f1`);
  await page.getByRole("group", { name: "Ada Example" }).getByLabel("Yes, I will be there").press("Space");
  // Sized for guests of any age: 16px labels and a full 44px tap.
  await expect(page.getByText(/what you eat/).first()).toHaveCSS("font-size", "16px");
  expect((await page.getByRole("button", { name: "Add a guest" }).first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole("group", { name: "Bo Example" }).getByLabel("No, I can’t make it").press("Space");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "test-results/household.png", fullPage: true });
  await page.waitForTimeout(2600);
  await page.getByRole("button", { name: "Send our answers" }).press("Enter");
  await expect(page.getByText("Thank you, Ada Example and Bo Example")).toBeVisible();
  await expect(page.getByRole("link", { name: "Add to calendar" })).toHaveAttribute("download", "wedding.ics");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: "test-results/thanks.png", fullPage: true });
  expect(sent).toBe(2);
  await page.reload();
  await expect(page.getByRole("group", { name: "Bo Example" }).getByLabel("No, I can’t make it")).toBeChecked();
  await expect(page.getByRole("button", { name: "Send our answers" })).toBeDisabled();
});

test("a link with no key, or one taken down, says so", async ({ page }) => {
  await page.route(API, (route) => route.fulfill({ status: 404, json: { error: "This link is not live." } }));
  await page.goto(`/rsvp/${TOKEN}`);
  await expect(page.getByText(/missing the part after the #/)).toBeVisible();
  await page.goto(`/rsvp/${TOKEN}#k=${"a".repeat(43)}`);
  // Only the fragment changed, which the browser does not reload for.
  await page.reload();
  await expect(page.getByText("This link is not live. Ask whoever sent it for a new one.")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

// Each card is drawn when a chat app asks, from font files read off disk.
test("every kind of guest link has its own preview card", async ({ request }) => {
  const cards = new Set<string>();
  for (const kind of ["rsvp", "site", "seat"]) {
    const card = await request.get(`/${kind}/${TOKEN}/opengraph-image`);
    expect(card.headers()["content-type"]).toBe("image/png");
    expect(card.ok()).toBe(true);
    cards.add((await card.body()).toString("base64"));
  }
  expect(cards.size).toBe(3);
});
