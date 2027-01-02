import { describe, expect, it } from "vitest";
import { adjacent, sideBySide } from "./neighbours";

const round = Array.from({ length: 8 }, (_, i) => ({ x: 100 * Math.cos((i * Math.PI) / 4), y: 100 * Math.sin((i * Math.PI) / 4) }));
/** Four a side of a long table, facing chairs nearer than neighbours, as on a real banquet. */
const banquet = [-1, 1].flatMap((side) => [0, 1, 2, 3].map((i) => ({ x: i * 130, y: side * 56, side })));
const together = (chairs: typeof round, seats: Array<string | null>, a: string, b: string) => adjacent(chairs, seats.indexOf(a), seats.indexOf(b));

describe("seating two side by side", () => {
  it("wraps round a round table, and does not count across a long one", () => {
    expect(adjacent(round, 7, 0)).toBe(true);
    expect(adjacent(banquet, 3, 4)).toBe(false);
    expect(adjacent(banquet, 0, 4)).toBe(false);
  });

  it.each([["round", round], ["banquet", banquet]])("gives a pair neighbouring chairs at a %s table, keeping everyone there", (_, chairs) => {
    const present = ["a", "b", "c", "d", "e"];
    const { seats, kept } = sideBySide(chairs, present, ["a", "c", null, null, "d", "e", null, "b"], [["a", "d"], ["b", "e"]]);
    expect(kept).toHaveLength(2);
    expect(together(chairs, seats, "a", "d")).toBe(true);
    expect(together(chairs, seats, "b", "e")).toBe(true);
    expect(seats.filter(Boolean).sort()).toEqual(present);
  });

  it("puts two others either side of one, and says when a third cannot be", () => {
    const { seats, kept } = sideBySide(round, ["a", "b", "c", "d"], [], [["a", "b"], ["a", "c"], ["a", "d"]]);
    expect(kept).toEqual([["a", "b"], ["a", "c"]]);
    expect(together(round, seats, "a", "b") && together(round, seats, "a", "c")).toBe(true);
  });

  it("leaves chairs alone when a pair is already together", () => {
    const current = ["c", "a", "b", null, null, null, null, null];
    expect(sideBySide(round, ["a", "b", "c"], current, [["a", "b"]]).seats).toEqual(current);
  });
});
