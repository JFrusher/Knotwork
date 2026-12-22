import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/*
 * What a guest's link to the couple's website does on a phone. The page, its
 * photo and the reply form are sealed here the way the app seals them (AES-GCM,
 * the key in the fragment) and served where the app serves them.
 */
test.use({ viewport: { width: 390, height: 844 } });

const TOKEN = "0123456789abcdef0123456789abcdef";
const RSVP = "fedcba9876543210fedcba9876543210";
const SEATS = "abcdefabcdefabcdefabcdefabcdef12";

async function aSealedSite(page: Page, look: string) {
  await page.goto("/support");
  const { key, site, photo, form, seats } = await page.evaluate(
    async ({ look, RSVP, SEATS }) => {
      const raw = crypto.getRandomValues(new Uint8Array(32));
      const b64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
      const key = b64(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const cryptoKey = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt"]);
      const seal = async (bytes: Uint8Array<ArrayBuffer>) => {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        return { ciphertext: b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, bytes))), iv: b64(iv) };
      };
      const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 800;
      const draw = canvas.getContext("2d")!;
      draw.fillStyle = "#7a8f86";
      draw.fillRect(0, 0, 1200, 800);
      const picture = await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob!), "image/jpeg"));
      const section = (id: string, heading: string, rest: object = {}) => ({ id, heading, text: "", button: null, items: [], empty: false, ...rest });
      return {
        key,
        site: await seal(
          json({
            v: 1, look, words: "uk", names: "Alex & Sam", date: "2028-06-01", venue: "The Old Granary", reply: { token: RSVP, key }, seats: { token: SEATS, key },
            sections: [
              section("day", "The day", { items: [{ time: "14:00", title: "Ceremony", text: "The barn", link: null }] }),
              section("travel", "Getting there", { button: { label: "Open in maps", href: "https://www.google.com/maps/search/?api=1&query=The%20Old%20Granary" } }),
              section("stay", "Places to stay", { items: [{ time: "", title: "The Example Inn", text: "Ten minutes away", link: "https://example.com/" }] }),
              section("gifts", "Gifts", { text: "Having you there is plenty." }),
              section("reply", "Will you be there?"),
              section("seats", "Find your seat"),
            ],
          }),
        ),
        photo: await seal(new Uint8Array(await picture.arrayBuffer())),
        seats: await seal(
          json({
            coupleNames: "Alex & Sam", venueName: "The Old Granary", date: "2028-06-01", publishedAt: "2028-01-01T09:00:00Z",
            guests: [{ name: "Eleanor Vane", table: "Table 3", tableId: "t3", seat: 2 }],
            tables: [{ id: "t3", label: "Table 3", x: 200, y: 200, type: "round", capacity: 8, rotation: 0 }],
            room: { pixelsPerUnit: 100, animate: false, markSeat: true, spaces: [], zones: [] },
          }),
        ),
        form: await seal(
          json({
            v: 1, linkId: "l", names: "Alex & Sam", date: "2028-06-01", venue: "The Old Granary", intro: "", mode: "named",
            fields: { diet: true, message: true, cantSay: true }, plusOnes: { allowed: 1 }, adultsOnly: false, closesAt: "2028-05-01T22:59:59Z", acceptsLate: false,
            people: [{ name: "Rafferty Sørensen", key: "aaaaaaaaaaaaaaaaaaaaaa", household: "home" }, { name: "Eleanor Vane", key: "bbbbbbbbbbbbbbbbbbbbbb" }],
          }),
        ),
      };
    },
    { look, RSVP, SEATS },
  );
  await page.route(`**/api/share/${SEATS}`, (route) => route.fulfill({ json: seats }));
  await page.route(`**/api/site/${TOKEN}`, (route) => route.fulfill({ json: { ...site, hasPhoto: true } }));
  await page.route(`**/api/site/${TOKEN}/photo`, (route) => route.fulfill({ json: photo }));
  await page.route(`**/api/rsvp/${RSVP}`, (route) => route.fulfill({ json: route.request().method() === "POST" ? {} : { ...form, closed: false } }));
  return key;
}

const violations = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);

for (const look of ["classic", "modern", "script"]) {
  test(`a guest opens the ${look} website, sees its photo, and replies in it`, async ({ page }) => {
    const key = await aSealedSite(page, look);
    await page.goto(`/site/${TOKEN}#k=${key}&h=home`);
    await expect(page.getByRole("heading", { name: "Alex & Sam", level: 1 })).toBeVisible();
    const photo = page.getByRole("img", { name: "Cover photo" });
    await expect(photo).toBeVisible();
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200);
    await expect(page.getByText("1 June 2028")).toBeVisible();
    await expect(page.getByRole("link", { name: "The Example Inn’s website" })).toHaveAttribute("rel", "noreferrer");
    await page.getByRole("textbox", { name: "Your name" }).fill("elea");
    await expect(page.getByRole("img", { name: "The room. Table 3, seat 2 is highlighted." })).toBeVisible();

    // Their household's link has their names ready.
    await page.getByRole("button", { name: "Rafferty Sørensen" }).press("Enter");
    await page.getByLabel("Yes, I will be there").check();
    expect(await violations(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // Not before a person could have filled it in.
    await page.waitForTimeout(2600);
    await page.getByRole("button", { name: "Send my answer" }).press("Enter");
    await expect(page.getByText("Thank you, Rafferty Sørensen")).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
}

test("once replies have run out the site still opens, and says so where the form was", async ({ page }) => {
  const key = await aSealedSite(page, "classic");
  await page.route(`**/api/rsvp/${RSVP}`, (route) => route.fulfill({ status: 404, json: { error: "This link is not live." } }));
  await page.goto(`/site/${TOKEN}#k=${key}`);
  // The couple's page, so not the app's own footer.
  await expect(page.getByRole("contentinfo").getByRole("link")).toHaveText(["Made with Knotwork", "Privacy", "Source code"]);
  await expect(page.getByRole("heading", { name: "Alex & Sam", level: 1 })).toBeVisible();
  await expect(page.getByText("Replies have closed. Please ask the couple.")).toBeVisible();
});

test("a link with no key, or one taken down, says so", async ({ page }) => {
  await page.route(`**/api/site/${TOKEN}`, (route) => route.fulfill({ status: 404, json: { error: "This link is not live." } }));
  await page.goto(`/site/${TOKEN}`);
  await expect(page.getByText(/missing the part after the #/)).toBeVisible();
  await page.goto(`/site/${TOKEN}#k=${"a".repeat(43)}`);
  // Only the fragment changed, which the browser does not reload for: the page reads it again itself.
  await expect(page.getByText("This link is not live. Ask whoever sent it for a new one.")).toBeVisible();
  expect(await violations(page)).toEqual([]);
});
