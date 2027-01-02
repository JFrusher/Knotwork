import { expect, test } from "@playwright/test";

/* The winter theme turns on after the page is drawn, so it must not move what somebody is about to press. */
test("the snowflake beside the wordmark does not move the header", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-06-15T12:00:00"));
  await page.goto("/");
  const tools = page.getByRole("navigation", { name: "Tools" }).getByRole("link", { name: "Add or remove tools" });
  const before = (await tools.boundingBox())!.x;
  await page.evaluate(() => (document.documentElement.dataset.season = "winter"));
  await expect(page.getByRole("link", { name: /, Overview$/ }).locator("svg")).toBeVisible();
  expect((await tools.boundingBox())!.x).toBe(before);
});
