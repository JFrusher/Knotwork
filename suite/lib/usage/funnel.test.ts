import { expect, test } from "vitest";
import { funnel, type UsageRow } from "./funnel";

const row = (over: Partial<UsageRow>): UsageRow => ({
  ref: "a", day: "2026-12-21", guests: 0, seated: 0, timeline_blocks: 0, stationery_started: false, guest_link: false, helper_links: 0, ...over,
});

test("each wedding counts once per stage, on the first night it got there", () => {
  const { weddings, stages } = funnel([
    row({}),
    row({ day: "2026-12-22", guests: 4, seated: 2 }),
    row({ day: "2026-12-23", guests: 4, seated: 4 }),
    row({ ref: "b", guests: 3 }),
  ]);
  const by = Object.fromEntries(stages.map((s) => [s.label, s]));
  expect(weddings).toBe(2);
  expect(by["First guest"]?.firstDays).toEqual(["2026-12-21", "2026-12-22"]);
  expect(by["Half seated"]?.firstDays).toEqual(["2026-12-22"]);
  expect(by["Everyone seated"]?.firstDays).toEqual(["2026-12-23"]);
  expect(by["First helper link"]?.reached).toBe(0);
});
