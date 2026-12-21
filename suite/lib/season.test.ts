import { expect, it } from "vitest";
import { seasonOn } from "./season";

it("is winter from 1 December to 6 January and nothing else", () => {
  expect(seasonOn(new Date(2026, 10, 30))).toBeNull();
  expect(seasonOn(new Date(2026, 11, 1))).toBe("winter");
  expect(seasonOn(new Date(2027, 0, 6))).toBe("winter");
  expect(seasonOn(new Date(2027, 0, 7))).toBeNull();
  expect(seasonOn(new Date(2027, 6, 1))).toBeNull();
});
