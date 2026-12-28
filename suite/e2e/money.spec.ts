import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { seedExampleWedding } from "./wedding";

/*
 * Money is changed in one place, and what is changed there is what the rest of
 * the wedding reads: What is left, the front page, and Delegation, which keeps
 * the suppliers but no longer their costs.
 */
test("a balance paid, and a budget cut, show wherever money is counted", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/money");

  const totals = page.getByRole("region", { name: "In all" });
  await expect(totals).toContainText("Paid£3,325");

  const toPay = page.getByRole("region", { name: "To pay" });
  const caterer = toPay.getByRole("listitem").filter({ hasText: "Smith & Doyle Catering — balance" });
  await expect(caterer).toContainText("Due 18 May 2028");
  await expect(caterer).toContainText("£7,400");
  await caterer.getByRole("button", { name: "Paid today" }).click();
  await expect(caterer).toHaveCount(0);
  await expect(totals).toContainText("Paid£10,725");
  await expect(page.getByRole("row", { name: /Smith & Doyle Catering/ }).getByLabel("Smith & Doyle Catering: balance paid on")).not.toHaveValue("");

  await totals.getByLabel("Budget").fill("15000");
  await page.keyboard.press("Tab");
  await expect(totals).toContainText("£865 over the budget");

  // Across the app, as a person would go: a full reload straight after an edit
  // races the write to this browser's storage, which is not what this is about.
  await page.getByRole("banner").getByRole("link", { name: "Alex & Sam, Overview" }).click();
  await expect(page.getByRole("region", { name: "Where things stand" }).getByRole("link", { name: /Money\s*£15,865 of £15,000/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Also left" })).toContainText("Committed £15,865 against a budget of £15,000.");

  await page.getByRole("navigation", { name: "Tools" }).getByRole("link", { name: "Delegation" }).click();
  await expect(page.getByRole("spinbutton", { name: "Budget" })).toHaveCount(0);
  // Delegation's own pointer to Money, not the header's tab of the same name.
  await expect(page.getByRole("main").getByRole("link", { name: "Money" })).toBeVisible();
});

test("a quote typed by keyboard shows what it will really cost, and survives a reload", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/money");

  const quotes = page.getByRole("region", { name: "Quotes" });
  await quotes.getByRole("button", { name: "Add a quote" }).press("Enter");
  await quotes.getByLabel("New quote: supplier").fill("Fern & Field");
  await page.keyboard.press("Tab");
  await quotes.getByLabel("Fern & Field: price of line 1").fill("1000");
  await page.keyboard.press("Tab");
  await quotes.getByLabel("Fern & Field: VAT or tax", { exact: true }).selectOption("added");
  await quotes.getByLabel("Fern & Field: VAT or tax rate").fill("20");
  await page.keyboard.press("Tab");
  await expect(quotes).toContainText("You will pay £1,200");

  await quotes.getByRole("button", { name: "Use this quote" }).press("Enter");
  await expect(quotes.getByLabel("Supplier in the budget")).toBeFocused();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await quotes.getByRole("button", { name: "Save to the budget" }).press("Enter");
  await expect(page.getByLabel("Fern & Field: cost")).toHaveValue("1200");

  await page.getByRole("banner").getByRole("link", { name: "Alex & Sam, Overview" }).click();
  await page.reload();
  await page.goto("/money");
  await expect(quotes).toContainText("You will pay £1,200");
});

test("a pasted email is shown as it will be sent, with no contact details, then fills in a quote", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/money");
  let body = "";
  let answer!: () => void;
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/api/quotes/read", async (route) => {
    body = route.request().postData()!;
    await held;
    await route.fulfill({
      json: {
        supplier: "Fern & Field",
        what: "Flowers",
        lines: [{ text: "Bouquet", qty: 1, each: 120, service: false }],
        servicePercent: null,
        vat: "included",
        vatPercent: null,
        deposit: null,
        depositIsPercent: true,
        goodUntil: "",
        balanceDueOn: "",
        check: ["Minimum spend is £600."],
      },
    });
  });

  const quotes = page.getByRole("region", { name: "Quotes" });
  await quotes.getByRole("button", { name: "Read an email, PDF or photo" }).press("Enter");
  await expect(quotes.getByLabel("Paste their email")).toBeFocused();
  await quotes.getByLabel("Paste their email").fill("Bouquet £120\nRing 07700 900123 or sam@petal.example");
  await quotes.getByRole("button", { name: "Show what will be sent" }).press("Enter");
  await expect(quotes.getByLabel("What will be sent")).toHaveValue("Bouquet £120\nRing (removed) or (removed)");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(body).toBe("");

  await quotes.getByRole("button", { name: "Send and fill in a quote" }).press("Enter");
  // A quote added while this one is being read must survive the answer.
  await quotes.getByRole("button", { name: "Add a quote" }).press("Enter");
  await quotes.getByLabel("New quote: supplier").fill("Added meanwhile");
  await page.keyboard.press("Tab");
  answer();
  await expect(quotes).toContainText("Check every figure against what they sent.");
  await expect(quotes).toContainText("Minimum spend is £600.");
  await expect(quotes.getByLabel("Fern & Field: price of line 1")).toHaveValue("120");
  await expect(quotes).toContainText("Added meanwhile");
  expect(body).not.toContain("07700");
  expect(body).not.toContain("petal.example");
});

test("a typed PDF is read on the device into the box", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/money");
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText("Bouquet 120 pounds", { x: 50, y: 700 });
  const quotes = page.getByRole("region", { name: "Quotes" });
  await quotes.getByRole("button", { name: "Read an email, PDF or photo" }).click();
  await quotes.getByLabel("Or choose a PDF, or photos of it").setInputFiles({ name: "quote.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) });
  await expect(quotes.getByLabel("Paste their email")).toHaveValue("Bouquet 120 pounds");
});

const PAGE_READ = {
  supplier: "Fern & Field",
  what: "Flowers",
  lines: [{ text: "Bouquet", qty: 1, each: 120, service: false }],
  servicePercent: null,
  vat: "included",
  vatPercent: null,
  deposit: null,
  depositIsPercent: true,
  goodUntil: "",
  balanceDueOn: "",
  check: [],
};

test("a scanned PDF is shown as pictures, and a page that fails is asked again without losing the first", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/money");
  const sent: string[] = [];
  await page.route("**/api/quotes/read", async (route) => {
    sent.push(route.request().postDataJSON().image);
    await route.fulfill(sent.length === 2 ? { status: 503, json: { error: "The AI service is busy." } } : { json: PAGE_READ });
  });
  const pdf = await PDFDocument.create();
  // No words on either page, as a scan has none.
  for (let i = 0; i < 2; i += 1) pdf.addPage().drawRectangle({ x: 50 + i * 100, y: 600, width: 100, height: 100 });
  const quotes = page.getByRole("region", { name: "Quotes" });
  await quotes.getByRole("button", { name: "Read an email, PDF or photo" }).click();
  await quotes.getByLabel("Or choose a PDF, or photos of it").setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from(await pdf.save()) });
  await expect(quotes.getByRole("img", { name: "Page 2 as it will be sent" })).toBeVisible();
  expect(sent).toHaveLength(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await quotes.getByRole("button", { name: "Send and fill in a quote" }).press("Enter");
  await expect(quotes.getByRole("alert")).toContainText("Page 2: The AI service is busy.");
  await expect(quotes.getByRole("button", { name: "Use the pages already read" })).toBeVisible();
  await quotes.getByRole("button", { name: "Send and fill in a quote" }).press("Enter");
  await expect(quotes.getByLabel("Fern & Field: price of line 2")).toHaveValue("120");
  expect(sent).toHaveLength(3);
  expect(sent[2]).toBe(sent[1]);
  expect(sent[0]).toMatch(/^data:image\/jpeg;base64,/);
});

// A black box, fax-compressed as office scanners do it.
const FAX_SCAN = "JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PgplbmRvYmoKMiAwIG9iago8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PgplbmRvYmoKMyAwIG9iago8PC9UeXBlL1BhZ2UvUGFyZW50IDIgMCBSL01lZGlhQm94WzAgMCA0MDAgNTYwXS9SZXNvdXJjZXM8PC9YT2JqZWN0PDwvSSA0IDAgUj4+Pj4vQ29udGVudHMgNSAwIFI+PgplbmRvYmoKNCAwIG9iago8PC9UeXBlL1hPYmplY3QvU3VidHlwZS9JbWFnZS9XaWR0aCA0MDAvSGVpZ2h0IDU2MC9Db2xvclNwYWNlL0RldmljZUdyYXkvQml0c1BlckNvbXBvbmVudCAxL0ZpbHRlci9DQ0lUVEZheERlY29kZS9EZWNvZGVQYXJtczw8L0sgLTEvQ29sdW1ucyA0MDAvUm93cyA1NjAvQmxhY2tJczEgdHJ1ZT4+L0xlbmd0aCAxOTE+PnN0cmVhbQomoGgL/////////////yDYbD///////////////////////////////////////////////////////////////////////////////////////////////////////////j///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////wAQAQplbmRzdHJlYW0KZW5kb2JqCjUgMCBvYmoKPDwvTGVuZ3RoIDI4Pj5zdHJlYW0KcSA0MDAgMCAwIDU2MCAwIDAgY20gL0kgRG8gUQplbmRzdHJlYW0KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAwOSAwMDAwMCBuIAowMDAwMDAwMDU0IDAwMDAwIG4gCjAwMDAwMDAxMDUgMDAwMDAgbiAKMDAwMDAwMDIxOSAwMDAwMCBuIAowMDAwMDAwNjI1IDAwMDAwIG4gCnRyYWlsZXIKPDwvU2l6ZSA2L1Jvb3QgMSAwIFI+PgpzdGFydHhyZWYKNzAwCiUlRU9G";

test("a fax-compressed scan is shown with its ink, not as a blank page", async ({ page }) => {
  await page.goto("/money");
  const quotes = page.getByRole("region", { name: "Quotes" });
  await quotes.getByRole("button", { name: "Read an email, PDF or photo" }).click();
  await quotes.getByLabel("Or choose a PDF, or photos of it").setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from(FAX_SCAN, "base64") });
  const darkest = await quotes.getByRole("img", { name: "Page 1 as it will be sent" }).evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const canvas = new OffscreenCanvas(img.naturalWidth, img.naturalHeight);
    const draw = canvas.getContext("2d")!;
    draw.drawImage(img, 0, 0);
    return draw.getImageData(0, 0, canvas.width, canvas.height).data.reduce((low, value, i) => (i % 4 === 0 && value < low ? value : low), 255);
  });
  expect(darkest).toBeLessThan(60);
});

test("a photo is made smaller on the device before it is shown", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/money");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 3200;
    canvas.height = 2400;
    canvas.getContext("2d")!.fillRect(0, 0, 100, 100);
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  const quotes = page.getByRole("region", { name: "Quotes" });
  await quotes.getByRole("button", { name: "Read an email, PDF or photo" }).click();
  await quotes.getByLabel("Or choose a PDF, or photos of it").setInputFiles({ name: "quote.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  const shown = quotes.getByRole("img", { name: "Page 1 as it will be sent" });
  await expect(shown).toHaveAttribute("src", /^data:image\/jpeg/);
  expect(await shown.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1600, 1200]);
});

test("using a quote from a long-named supplier does not widen a phone screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page);
  await page.goto("/money");
  const supplier = "Hollow Oak Kitchen and Catering Company";
  const quotes = page.getByRole("region", { name: "Quotes" });
  await quotes.getByRole("button", { name: "Add a quote" }).click();
  await quotes.getByLabel("New quote: supplier").fill(supplier);
  await page.keyboard.press("Tab");
  await quotes.getByLabel(`${supplier}: price of line 1`).fill("1000");
  await page.keyboard.press("Tab");
  await quotes.getByRole("button", { name: "Use this quote" }).click();
  await expect(quotes.getByLabel("Supplier in the budget")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("on a phone each supplier is one line saying what is owed, and opens by keyboard to pay it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page);
  await page.goto("/money");
  const row = page.getByRole("button", { name: /^Smith & Doyle Catering/ });
  await expect(row).toContainText("£7,400 to pay by 18 May 2028");
  const cost = page.getByLabel("Smith & Doyle Catering: cost");
  await expect(cost).toBeHidden();
  await row.press("Enter");
  await expect(cost).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Balance paid today" }).press("Enter");
  await expect(row).toContainText("Paid in full");
});

test("on a phone a deposit owed before any cost is agreed still shows on the supplier's line", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedExampleWedding(page);
  await page.goto("/money");
  const row = page.getByRole("button", { name: /^Smith & Doyle Catering/ });
  await row.click();
  await page.getByLabel("Smith & Doyle Catering: cost").fill("");
  await page.getByLabel("Smith & Doyle Catering: deposit", { exact: true }).fill("500");
  await page.getByLabel("Smith & Doyle Catering: deposit paid on").fill("");
  await expect(row).toContainText("£500 to pay");
});

test("the couple's own currency is chosen in Settings and Money follows", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/settings");
  await page.getByRole("combobox", { name: "Money" }).selectOption("USD");
  await page.goto("/money");
  await expect(page.getByRole("main")).toContainText("$15,865");
  await expect(page.getByRole("main")).not.toContainText("£");
});
