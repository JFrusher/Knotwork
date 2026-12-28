import { expect, test } from "@playwright/test";
import { seedExampleWedding, storedWedding } from "./wedding";

/* Buttons that were missing or out of sight, found by walking the app as six different people. */
test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true });

  test("the header's buttons are big enough for a finger", async ({ page }) => {
    await seedExampleWedding(page);
    await page.goto("/money");
    for (const name of ["Find anything", "How this page works", "Nothing to undo"]) {
      const box = (await page.getByRole("banner").getByRole("button", { name }).boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
  });

  test("a moment removed from the day can be undone", async ({ page }) => {
    await seedExampleWedding(page);
    await page.goto("/timeline");
    const moments = page.getByRole("main").getByRole("listitem");
    await expect(moments).toHaveCount(27);
    await moments.first().getByRole("button").click();
    await page.getByRole("button", { name: /^Remove / }).click();
    await expect(moments).toHaveCount(26);
    await page.getByRole("button", { name: "Undo removing a moment" }).click();
    await expect(moments).toHaveCount(27);
  });

  test("guests can be sorted either way", async ({ page }) => {
    await seedExampleWedding(page);
    await page.goto("/guests");
    const first = page.getByRole("button", { name: /name, email and address$/ }).first();
    const top = await first.getAttribute("aria-label");
    await page.getByRole("button", { name: "Reverse order" }).click();
    await expect(first).not.toHaveAttribute("aria-label", top!);
  });

  test("ticking a guest far down the list keeps the actions on screen, and one can be taken off from their name", async ({ page }) => {
    await seedExampleWedding(page);
    await page.goto("/guests");
    await page.getByRole("checkbox", { name: /^Tick / }).nth(50).check();
    await expect(page.getByRole("group", { name: "Change the ticked guests" })).toBeInViewport();
    await page.getByRole("button", { name: "Untick all" }).click();

    await page.getByRole("checkbox", { name: /^Tick / }).nth(50).check();
    await page.getByRole("button", { name: /name, email and address$/ }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Take off the list" }).click();
    await page.getByRole("dialog", { name: /^Take / }).getByRole("button", { name: /^Take / }).click();
    await expect.poll(async () => (await storedWedding(page)).guests).toBe(105);
    await expect(page.getByText("One guest ticked")).toBeVisible();
  });
});

test("the header never shows half a tool's name, and names the page you are on", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await seedExampleWedding(page);
  await page.goto("/money");
  const tools = page.getByRole("navigation", { name: "Tools" });
  await expect(tools.getByRole("button", { name: "All tools" })).toHaveText(/Money/);
  const edge = (await tools.locator("div").first().boundingBox())!;
  for (const tab of await tools.getByRole("link").all()) {
    const box = (await tab.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(edge.x + edge.width + 1);
  }
});

test("Publish and share takes you, and the keyboard, to the publishing box", async ({ page }) => {
  await seedExampleWedding(page);
  await page.goto("/website");
  await page.getByRole("button", { name: "Publish and share" }).press("Enter");
  const box = page.getByRole("region", { name: "Send it to your guests" });
  await expect(box).toBeFocused();
  // Below the header that stays at the top, not behind it.
  const header = (await page.getByRole("banner").boundingBox())!;
  await expect.poll(async () => (await box.boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height);
});
