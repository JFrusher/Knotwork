// @vitest-environment node
import { expect, test } from "vitest";
import { arrivalOf, withArrivals, withCards } from "./arrivals";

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

test("a card's name and phone win over those typed in the Timeline, which fill in only what the card lacks", () => {
  const typed = [
    { tag: "florist", displayName: "Ivy", phone: "01632 960001", notes: "Van at the back" },
    { tag: "band", displayName: "The Wrights", phone: "01632 960002" },
    { tag: "cars", displayName: "County Cars" },
  ];
  const cards = [
    { tag: "florist", name: "Ivy & Vane", phone: "01632 960009" },
    { tag: "band", name: "band", phone: "" },
    { tag: "cake", name: "Crumb", phone: "01632 960003" },
    { tag: null, name: "Ushers", phone: "" },
  ];
  expect(withCards(typed, cards)).toEqual([
    { tag: "florist", displayName: "Ivy & Vane", phone: "01632 960009", arrivalMin: null, notes: "Van at the back" },
    { tag: "band", displayName: "The Wrights", phone: "01632 960002", arrivalMin: null },
    { tag: "cars", displayName: "County Cars" },
    { tag: "cake", displayName: "Crumb", phone: "01632 960003", arrivalMin: null },
  ]);
});
