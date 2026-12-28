import { describe, expect, it } from "vitest";
import { getTableGeometry, SEAT_OFFSET } from "@/apps/seating/utils/seatPositions";
import { placesAround } from "./places";

/** A point `into` the table from a place, to check the place faces the table. */
const inward = (place: { x: number; y: number; turn: number }, into: number) => ({
  x: place.x + Math.sin((place.turn * Math.PI) / 180) * into,
  y: place.y - Math.cos((place.turn * Math.PI) / 180) * into,
});

describe("placesAround", () => {
  it.each(["round", "rect", "banquet", "top-table", "cabaret", "kids"])("lays one place per chair on a %s table, each facing the table", (type) => {
    const table = getTableGeometry({ type, capacity: 8 });
    const places = placesAround(table);
    expect(places).toHaveLength(8);
    places.forEach((place, i) => {
      const seat = table.seats[i];
      const at = inward(place, 10);
      // On the edge in front of the chair, and ten in from there is ten further from it.
      expect(Math.hypot(place.x - seat.x, place.y - seat.y)).toBeCloseTo(SEAT_OFFSET);
      expect(Math.hypot(at.x - seat.x, at.y - seat.y)).toBeCloseTo(SEAT_OFFSET + 10);
    });
  });

  it("lays two places side by side at a sweetheart table, which Seating draws without chairs", () => {
    const [left, right] = placesAround(getTableGeometry({ type: "sweetheart", capacity: 2 }));
    expect(left.x).toBeCloseTo(-right.x);
    expect(left.y).toBeCloseTo(right.y);
    expect(left.y).toBeGreaterThan(0);
  });

  it("faces the diner at the bottom of a round table straight up, and the one at the top straight down", () => {
    const places = placesAround(getTableGeometry({ type: "round", capacity: 4 }));
    expect(places[2].turn).toBeCloseTo(0);
    expect(Math.abs(places[0].turn)).toBeCloseTo(180);
  });
});
