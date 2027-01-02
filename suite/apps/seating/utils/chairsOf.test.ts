import { describe, expect, it } from "vitest";
import { adjacent } from "@/lib/seating/neighbours";
import { chairsOf } from "./seatPositions";

describe("which chairs are next to each other", () => {
  it("is the one beside and never the one facing, at a real banquet table", () => {
    const chairs = chairsOf({ type: "banquet", capacity: 8 });
    const facing = chairs.findIndex((c, i) => i > 0 && Math.abs(c.x - chairs[0]!.x) < 1);
    expect(facing).toBeGreaterThan(0);
    expect(adjacent(chairs, 0, facing)).toBe(false);
    expect(chairs.some((_, i) => adjacent(chairs, 0, i))).toBe(true);
  });
});
