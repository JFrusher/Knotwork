import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { openSeating, seedExampleWedding } from "./wedding";

test.setTimeout(120_000);

/** Two guests of the example wedding asked to sit together and also kept apart, so one wish cannot be met. */
async function open(page: Page, on: boolean, nextTo = false) {
  await page.route("**/api/switches/seating*", (route) => route.fulfill({ json: { on } }));
  await seedExampleWedding(page);
  await page.evaluate(
    (nextTo) =>
      new Promise<void>((resolve, reject) => {
        const db = indexedDB.open("keyval-store");
        db.onsuccess = () => {
          const store = db.result.transaction("keyval", "readwrite").objectStore("keyval");
          const read = store.get("knotwork.document");
          read.onsuccess = () => {
            const wedding = read.result;
            const coming = Object.values(wedding.guests as Record<string, { id: string; rsvpStatus: string; assignedTableId: string | null }>).filter((g) => g.rsvpStatus === "confirmed");
            // For a next-to wish, two already sharing a table but not a place beside each other: tables are weighed, chairs are what is tried here.
            const mate = coming.filter((g) => g.assignedTableId === coming[0]!.assignedTableId)[2]!;
            const [a, b] = [coming[0]!.id, nextTo ? mate.id : coming[1]!.id];
            wedding.seating.constraints = [{ id: "c", kind: "apart", guestIds: [a, b], note: "" }];
            wedding.seatingBrief = { answers: {"kids":"skip","sides":"skip","emphasis":"skip","topTable":"skip","access":"skip","band":"skip"}, pins: {}, skipped: true, emphasis: "families-tight", rules: [{ kind: "sameTable", guestIds: [a, b], weight: 10, by: "wishes" }] };
            if (nextTo) {
              wedding.seating.constraints = [];
              wedding.seatingBrief = { ...wedding.seatingBrief, rules: [], laterRules: [{ kind: "nextTo", guestIds: [a, b], weight: 10, by: "wishes" }] };
            }
            store.put(wedding, "knotwork.document").onsuccess = () => resolve();
          };
          read.onerror = () => reject(read.error);
        };
      }),
    nextTo,
  );
  await openSeating(page);
  await page.getByRole("button", { name: "Seat with Charis" }).click();
}

test("the new seating plans gently, reports the wish and says why it is missed", async ({ page }) => {
  await open(page, true);
  await expect(page.getByText("Your wishes: 0 of 1 met")).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: "test-results/new-seating-plan.png" });
  await page.getByRole("button", { name: /^Why not\?/ }).press("Enter");
  await expect(page.getByText("It can’t be done in this room, even without your other wishes.")).toBeVisible({ timeout: 60_000 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: "test-results/new-seating-why.png" });
  await page.getByRole("button", { name: "Start again instead" }).press("Enter");
  await expect(page.getByRole("button", { name: "Keep people where they are instead" })).toBeVisible();
  // The plan from scratch numbers its wishes afresh, so the reason is asked for again.
  await page.getByRole("button", { name: /^Why not\?/ }).press("Enter");
  await page.getByRole("button", { name: "Drop this wish" }).press("Enter");
  await expect(page.getByText(/Your wishes:/)).toHaveCount(0, { timeout: 60_000 });
});

test("a next-to wish ends with the two on neighbouring numbered chairs", async ({ page }) => {
  await open(page, true, true);
  await expect(page.getByText("Your wishes: 1 of 1 met")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/will have numbered seats/)).toBeVisible();
  await page.getByRole("button", { name: /^(Move|Seat)/ }).last().press("Enter");
  await expect(page.getByText("It's in your wedding now.")).toBeVisible();
  // Read what was saved: the two wished for, and their chairs.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<number | null>((resolve) => {
            const db = indexedDB.open("keyval-store");
            db.onsuccess = () => {
              const read = db.result.transaction("keyval").objectStore("keyval").get("knotwork.document");
              read.onsuccess = () => {
                const wedding = read.result;
                const [a, b] = wedding.seatingBrief.laterRules[0].guestIds as string[];
                const table = wedding.seating.tables[wedding.guests[a!].assignedTableId];
                const chairs = table.assignedGuestIds as Array<string | null>;
                const [i, j] = [chairs.indexOf(a!), chairs.indexOf(b!)];
                const gap = Math.abs(i - j);
                resolve(table.seatMode === "seat" && i >= 0 && j >= 0 ? Math.min(gap, table.capacity - gap) : null);
              };
            };
          }),
      ),
    )
    .toBe(1);
});

test("with the switch off, seating is as it was", async ({ page }) => {
  await open(page, false);
  await expect(page.getByRole("button", { name: "Try another" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Your wishes:|Start again instead/)).toHaveCount(0);
});
