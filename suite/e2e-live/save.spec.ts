import { createServerClient } from "@supabase/ssr";
import { type Browser, expect, test } from "@playwright/test";

/**
 * The live site saves, not only answers. It takes a test account's session
 * straight from Supabase (the site has no password box), so the login page is
 * not covered. The account: a password, one made-up wedding that it is a partner
 * of, with "One of you" filled in. Never a real couple's.
 */
// Both are public: every browser that opens the site is sent them.
const SUPABASE_URL = "https://divyddjzzibhayssmgll.supabase.co";
const SUPABASE_KEY = "sb_publishable_7FehY9eWICG8Xbr4xixcIA_zHRhdCzF";

async function signedIn(browser: Browser, baseURL: string) {
  const { LIVE_CHECK_EMAIL: email, LIVE_CHECK_PASSWORD: password } = process.env;
  if (!email || !password) throw new Error("Set LIVE_CHECK_EMAIL and LIVE_CHECK_PASSWORD to the test account.");
  const jar: { name: string; value: string }[] = [];
  const client = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: { getAll: () => [], setAll: (cookies) => void jar.push(...cookies) },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  // The cookies are written just after the sign-in resolves.
  await expect.poll(() => jar.some((cookie) => cookie.value)).toBe(true);
  const context = await browser.newContext();
  await context.addCookies(
    jar.filter((cookie) => cookie.value).map(({ name, value }) => ({ name, value, url: baseURL })),
  );
  const page = await context.newPage();
  await page.goto("/settings?tab=wedding");
  return page;
}

test("a change made while signed in is saved to the account", async ({ browser, baseURL }) => {
  const venue = `Live check ${new Date().toISOString()}`;
  const writer = await signedIn(browser, baseURL!);
  const field = writer.getByLabel("Venue", { exact: true });
  // The account's wedding has arrived, so the change lands on it and not on an empty one.
  await expect(writer.getByLabel("One of you")).not.toHaveValue("");
  await field.fill(venue);
  await field.press("Tab");

  // A second browser with nothing stored can only have read it from the server.
  await expect(async () => {
    const reader = await signedIn(browser, baseURL!);
    try {
      await expect(reader.getByLabel("Venue", { exact: true })).toHaveValue(venue);
    } finally {
      await reader.context().close();
    }
    // Spaced out: each try signs in again, and Supabase limits how often.
  }).toPass({ timeout: 60_000, intervals: [5_000] });
});
