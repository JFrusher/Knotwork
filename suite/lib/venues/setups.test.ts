import { describe, expect, it } from "vitest";
import { venuePageSchema } from "./page";

const item = { kind: "plate", name: "Plate", x: 0, y: 14.5, width: 25, height: 25, turn: 0, colour: "#fffdf8", brings: "venue" };
const setup = { name: "Guest tables", cloth: "#f6efe0", place: [item], middle: [] };
const page = (setups: unknown[]) => venuePageSchema.safeParse({ name: "The Barn", maxGuests: null, stock: [], layouts: [], setups });

describe("a venue page's table setups", () => {
  it("keeps how a table is laid and nothing of the wedding it was drawn in", () => {
    const read = page([{ ...setup, id: "s", tableIds: ["t1"], place: [{ ...item, id: "i" }] }]);
    expect(read.data!.setups).toEqual([setup]);
  });

  it("refuses what a stranger could use to make a browser fetch or draw without end", () => {
    expect(page([{ ...setup, cloth: "url(https://example.com/x.svg#a)" }]).success).toBe(false);
    // Only what a couple's copy keeps.
    expect(page([{ ...setup, cloth: "#f00" }]).success).toBe(false);
    expect(page([{ ...setup, place: [{ ...item, colour: "red;x" }] }]).success).toBe(false);
    expect(page([{ ...setup, place: [{ ...item, width: 1e9 }] }]).success).toBe(false);
    expect(page([{ ...setup, middle: Array(61).fill(item) }]).success).toBe(false);
    expect(page(Array(7).fill(setup)).success).toBe(false);
  });
});
