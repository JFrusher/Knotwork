// Retakes the README's screenshots from the live app's made-up example wedding: node docs/readme/capture.mjs, then build.mjs.
// Not retaken here: img/table.jpg (a 3D render), img/invite.jpg and img/seat.jpg (saved by hand).
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const base = "https://knotwork-suite.vercel.app";
const out = fileURLToPath(new URL("img/", import.meta.url));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined,
});
const context = await browser.newContext({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: 2, locale: "en-GB", reducedMotion: "reduce" });
const page = await context.newPage();

const open = async (route) => {
  await page.goto(`${base}/${route}`);
  await page.waitForTimeout(2500);
};
const shot = (name, x, y, width, height, options = {}) =>
  page.screenshot({ path: `${out}${name}.jpg`, type: "jpeg", quality: 82, clip: { x, y, width, height }, ...options });

await open("");
await page.getByRole("button", { name: "Explore the example wedding" }).click();
await page.waitForTimeout(3000);

await open("");
await page.addStyleTag({ content: `button[class*="fab" i], button[aria-label*="Charis" i] { visibility: hidden }` });
await shot("home", 40, 265, 1020, 465);
await open("seating");
await shot("room", 325, 280, 470, 355);
await page.locator('button[class*="fab" i], button[aria-label*="Charis" i]').last().click();
await page.waitForTimeout(1500);
await shot("charis", 231, 106, 636, 670);
for (const look of ["Classic", "Modern", "Script"]) {
  await open("website");
  await page.getByText(look, { exact: true }).click();
  await page.waitForTimeout(1200);
  await shot(`look-${look.toLowerCase()}`, 184, 322, 732, 400);
}
await open("wrapped");
await shot("wrapped", 55, 421, 383, 680, { fullPage: true });

await page.setViewportSize({ width: 390, height: 640 });
await open("binder");
await shot("binder-now", 0, 0, 390, 540);
await page.getByRole("tab", { name: "Find" }).or(page.getByRole("button", { name: "Find", exact: true })).first().click();
await page.getByRole("searchbox").or(page.getByRole("textbox")).first().fill("zainab");
await page.waitForTimeout(800);
await shot("binder-find", 0, 0, 390, 540);

await browser.close();
