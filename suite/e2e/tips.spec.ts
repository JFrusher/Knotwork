import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seedExampleWedding } from "./wedding";

/* The example has a day and 100 guests but, here, only the five default tools: Website is the first tip. */
const DEFAULT_TOOLS = ["seating", "place-cards", "timeline", "delegation", "group-shots"];

test("a tool the wedding has not added is offered, and Add shows it", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T10:00:00Z"));
  await seedExampleWedding(page, DEFAULT_TOOLS);
  await page.goto("/");

  const tip = page.getByRole("region", { name: "Tip: One link that tells guests everything" });
  await expect(tip).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await tip.getByRole("button", { name: "Add Website" }).click();
  await expect(page.getByRole("region", { name: /^Tip:/ })).toHaveCount(0);
  // Today's one thing was the tip: a spotlight does not take its place.
  await expect(page.getByRole("region", { name: /^Spotlight:/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Website" }).first()).toBeVisible();
});

test("Not for me, and the same tip does not come back", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T10:00:00Z"));
  await seedExampleWedding(page, DEFAULT_TOOLS);
  await page.goto("/");

  await page.getByRole("button", { name: "Not for me" }).click();
  await expect(page.getByRole("region", { name: /^Tip:/ })).toHaveCount(0);

  await page.clock.setFixedTime(new Date("2026-12-22T10:00:00Z"));
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Tip: One link that tells guests everything" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: /^Tip:/ })).toBeVisible();
});

test("with every tool added, a spotlight shows one feature at work, and Try it opens it", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T10:00:00Z"));
  await seedExampleWedding(page);
  await page.goto("/");

  const spotlight = page.getByRole("region", { name: "Spotlight: Name a card by clicking the chair" });
  await expect(spotlight).toBeVisible();
  await expect(spotlight.locator("video")).toHaveAttribute("src", "/spotlight/choose-a-seat.mp4");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await spotlight.getByRole("link", { name: "Try it" }).click();
  await expect(page).toHaveURL(/\/stationery$/);
});

test("Not interested, and tomorrow brings the next spotlight, not that one", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-21T10:00:00Z"));
  await seedExampleWedding(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Not interested" }).click();
  await expect(page.getByRole("region", { name: /^Spotlight:/ })).toHaveCount(0);

  await page.clock.setFixedTime(new Date("2026-12-22T10:00:00Z"));
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Spotlight: Let guests find their own seat" })).toBeVisible();
});

test("asked for less motion, the clip is a still with controls", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.setFixedTime(new Date("2026-12-21T10:00:00Z"));
  await seedExampleWedding(page);
  await page.goto("/");
  const video = page.getByRole("region", { name: /^Spotlight:/ }).locator("video");
  await expect(video).toHaveAttribute("controls", "");
  expect(await video.evaluate((el: HTMLVideoElement) => el.autoplay)).toBe(false);
});
