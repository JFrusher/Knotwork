import { describe, expect, it } from "vitest";
import { getTableGeometry } from "@/apps/seating/utils/seatPositions";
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
      // Ten further from the chair than the edge in front of it is.
      expect(Math.hypot(at.x - seat.x, at.y - seat.y)).toBeCloseTo(Math.hypot(place.x - seat.x, place.y - seat.y) + 10);
    });
  });

  it("faces the diner at the bottom of a round table straight up, and the one at the top straight down", () => {
    const places = placesAround(getTableGeometry({ type: "round", capacity: 4 }));
    expect(places[2].turn).toBeCloseTo(0);
    expect(Math.abs(places[0].turn)).toBeCloseTo(180);
  });
});
