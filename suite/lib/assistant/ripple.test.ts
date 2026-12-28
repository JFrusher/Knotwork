import { pounds } from "@/lib/money/pounds";
import { describe, expect, it } from "vitest";
import { ripple, rippleLines } from "./ripple";

const WEDDING = {
  counts: { yes: 90, waiting: 10, dietary: { vegan: 6, vegetarian: 4 } },
  tables: [{ capacity: 10, seated: 10 }, { capacity: 10, seated: 9 }, ...Array.from({ length: 8 }, () => ({ capacity: 10, seated: 8 }))],
  money: { budget: 25000, committed: 20000, left: 5000, drinksEstimate: 3000 },
};

describe("the ripple", () => {
  it("follows ten more guests through seats, spend, drinks, dietary needs and invitations", () => {
    expect(rippleLines(ripple(WEDDING, 10), pounds)).toEqual([
      "Guests: 100 expected now, 110 then.",
      "Seats: 10 short then, about 1 more table of the usual size.",
      "Spend: up to £2,000 more (estimate), at £200 a guest agreed so far; costs that do not grow with numbers make it less. Budget left then: £3,000.",
      "Drinks: about £300 more on the bar's estimate.",
      "Dietary needs: about 1 more, at the share there is now.",
      "Invitations: 10 more to send.",
    ]);
  });

  it("follows a cut the other way, and never below nobody", () => {
    const r = ripple(WEDDING, -500);
    expect(r.change).toBe(-100);
    expect(r.seats).toEqual({ now: 0, then: 100, tables: 0 });
    expect(rippleLines(ripple(WEDDING, -10), pounds)[1]).toBe("Seats: 10 left over then (0 now), so no new table.");
  });

  it("says nothing it cannot know: no tables, no spend, no bar", () => {
    const bare = { counts: { yes: 0, waiting: 0, dietary: {} }, tables: [], money: { budget: null, committed: 0, left: null, drinksEstimate: null } };
    expect(rippleLines(ripple(bare, 5), pounds)).toEqual(["Guests: 0 expected now, 5 then.", "Invitations: 5 more to send."]);
  });
});
