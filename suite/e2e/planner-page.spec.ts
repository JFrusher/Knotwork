import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("a couple reads a planner's page and sends an enquiry from the keyboard", async ({ page }) => {
  const shown = {
    brand: { name: "Rowan Lane Weddings", contact: "", website: "", colour: "#d4af37", logo: "" },
    page: { about: "Small weddings.", offers: [{ title: "Full planning", price: "from £1,800" }], reviews: [{ quote: "Calm from start to finish", who: "Ivy and Jo" }] },
    photos: [],
  };
  let sent: unknown;
  await page.route("**/api/p/rowan-lane", (route) => {
    if (route.request().method() === "POST") {
      sent = route.request().postDataJSON();
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ json: shown });
  });

  await page.goto("/p/rowan-lane");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rowan Lane Weddings");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByLabel("Your names").fill("Gus and Hal");
  await page.getByLabel("Email or phone").fill("gus@example.com");
  await page.getByLabel("Email or phone").press("Enter");
  await expect(page.getByRole("status")).toContainText("Sent.");
  expect(sent).toEqual({ names: "Gus and Hal", date: "", venue: "", contact: "gus@example.com", message: "" });
});

// A new planner, or one whose weddings are all done, is exactly who the page is meant to bring work to.
test("an enquiry reaches a planner who has no weddings yet", async ({ page }) => {
  await page.route("**/api/accounts/weddings?*", (route) => route.fulfill({ json: { weddings: [], me: "me" } }));
  await page.route("**/api/planner/clients", (route) => route.fulfill({ json: { clients: [] } }));
  await page.route("**/api/planner/page", (route) =>
    route.fulfill({ json: { account: "me", enquiries: [{ id: "1", names: "Gus and Hal", date: "", venue: "", contact: "gus@example.com", message: "" }] } }),
  );
  await page.goto("/weddings");
  await expect(page.getByRole("region", { name: "New from your page" })).toContainText("Gus and Hal");
});
