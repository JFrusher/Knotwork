// @vitest-environment node
import { expect, test } from "vitest";
import { arrivalOf, withArrivals } from "./arrivals";

const details = [{ tag: "florist", displayName: "Ivy", arrivalMin: 420 }, { tag: "band", arrivalMin: 1080 }];

test("a supplier's card wins over the time once typed in the Timeline, and an emptied one stays empty", () => {
  expect(arrivalOf({ tag: "florist" }, details)).toBe(420);
  expect(arrivalOf({ tag: "florist", arrivalMin: 375 }, details)).toBe(375);
  expect(arrivalOf({ tag: "florist", arrivalMin: null }, details)).toBeNull();
  expect(arrivalOf({ tag: null, arrivalMin: 600 }, details)).toBe(600);
  expect(arrivalOf({ tag: null }, details)).toBeNull();
});

test("what is read by tag has the cards' times, and keeps a tag no supplier is on", () => {
  expect(withArrivals(details, [{ tag: "florist", arrivalMin: 375 }, { tag: "cake", arrivalMin: 600 }, { tag: null, arrivalMin: 700 }])).toEqual([
    { tag: "florist", displayName: "Ivy", arrivalMin: 375 },
    { tag: "band", arrivalMin: 1080 },
    { tag: "cake", arrivalMin: 600 },
  ]);
});
