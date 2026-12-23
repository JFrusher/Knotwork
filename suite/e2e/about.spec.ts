import { expect, test } from "@playwright/test";

/* A couple deciding whether to trust Knotwork has no wedding yet, and should find who makes it from the front page. */
test("a new visitor can reach who is behind Knotwork from the front page by keyboard", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("link", { name: "Why it is free, and what happens to your wedding" });
  await link.focus();
  await page.keyboard.press("Enter");

  await expect(page.getByRole("heading", { level: 1, name: "Who’s behind Knotwork" })).toBeVisible();
  await expect(page.getByText("I couldn’t visualise it", { exact: false })).toBeVisible();
  await expect(page.getByText("We planned it with Knotwork.", { exact: false })).toBeVisible();
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Who's behind this" })).toBeVisible();
});
