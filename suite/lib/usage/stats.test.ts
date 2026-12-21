import { expect, test } from "vitest";
import { area, cumulative, histogram, insights, latest, median, perDay, planningStage, type Night, type Rating } from "./stats";

const night = (over: Partial<Night>): Night => ({
  ref: "a", day: "2026-12-21", guests: 0, seated: 0, tables: 0, timeline_blocks: 0, tools_on: null, stationery_started: false,
  guest_link: false, helper_links: 0, sittings: 0, feedback: 0, problems: 0, days_to_wedding: null, ...over,
});

test("latest keeps each wedding's newest night", () => {
  const rows = [night({ day: "2026-12-22", guests: 5 }), night({ day: "2026-12-21", guests: 1 }), night({ ref: "b", guests: 9 })];
  expect(latest(rows).map((r) => r.guests).sort()).toEqual([5, 9]);
});

test("histogram buckets by lower edge, with an open last bucket", () => {
  expect(histogram([0, 5, 10, 50], [1, 10], ["none", "1-9", "10+"]).map((b) => b.value)).toEqual([1, 1, 2]);
});

test("perDay fills quiet days with zeros, oldest first", () => {
  const series = perDay(["2026-12-21T01:00:00Z", "2026-12-21T09:00:00Z", "2026-12-19T00:00:00Z"], 3, new Date("2026-12-21T12:00:00Z"));
  expect(series).toEqual([{ label: "2026-12-19", value: 1 }, { label: "2026-12-20", value: 0 }, { label: "2026-12-21", value: 2 }]);
  expect(cumulative(series, 1).map((b) => b.value)).toEqual([2, 2, 4]);
});

test("median of an even and an odd list", () => {
  expect(median([1, 3])).toBe(2);
  expect(median([5, 1, 3])).toBe(3);
  expect(median([])).toBeNull();
});

test("planning stage counts undated weddings apart", () => {
  const buckets = planningStage([night({ days_to_wedding: 10 }), night({ days_to_wedding: -3 }), night({})]);
  expect(Object.fromEntries(buckets.map((b) => [b.label, b.value]))).toMatchObject({ "Under 30 days": 1, "Already happened": 1, "No date set": 1 });
});

test("a feedback page shows its first path segment only", () => {
  expect(area("/seating/abc?x=1")).toBe("seating");
  expect(area("")).toBe("home");
});

test("insights name the stall points and warn about a small sample", () => {
  const ratings: Rating[] = [{ topic: "problem", rating: 1, created_at: "2026-12-21T00:00:00Z", page: "/seating/secret-token" }];
  const text = insights([night({}), night({ ref: "b", guests: 4 })], ratings).join("\n");
  expect(text).toContain("Small sample: 2 weddings");
  expect(text).toContain("1 of 2 haven't added a guest yet");
  expect(text).toContain("has guests but nobody seated");
  expect(text).toContain("most from seating");
  expect(text).not.toContain("secret-token");
});
