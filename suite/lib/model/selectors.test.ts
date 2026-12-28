import { expect, test } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { readBar, readBoxes, readCast, readCeremony, readCrew, readGuests, readSeating, readShots, readTableSetups, readTimeline, resolvedDay, timelineDoc } from "./slices";
import { hiddenToolIds, shownTools } from "./toolbox";
import { barSum } from "@/lib/bar/sum";
import { readSeats } from "./seats";
import { roomRows } from "@/apps/stationery/state/fromRoom";

/**
 * Every slice reader must return the same object for the same document.
 *
 * These are called from inside store selectors. Under `useSyncExternalStore` a
 * selector that allocates hands back a new reference on every render, which is
 * an infinite update loop — React error #185 — not merely a slow render. It has
 * happened twice in this codebase, both times found by driving a browser rather
 * than by a test. This is that test.
 */

const doc = migrate({
  ...emptyKnotwork(),
  guests: { g1: { id: "g1", firstName: "Charis" } },
  seating: { tables: { t1: { id: "t1", label: "Table 1" } } },
  timeline: { lanes: ["Couple"], blocks: [], tagDetails: [] },
  crew: { teams: [], people: [], jobs: [] },
  shots: { cast: {}, sections: [{ id: "sec1", name: "Family", shots: [] }] },
  stationery: { rowSource: "plan" },
  tools: { shown: ["seating", "timeline"] },
});

test.each([
  ["guests", () => readGuests(doc)],
  ["seating", () => readSeating(doc)],
  ["timeline", () => readTimeline(doc)],
  ["crew", () => readCrew(doc)],
  ["shots", () => readShots(doc)],
  ["cast", () => readCast(doc)],
  ["ceremony", () => readCeremony(doc)],
  ["boxes", () => readBoxes(doc)],
  ["tableSetups", () => readTableSetups(doc)],
  ["bar", () => readBar(doc)],
  ["the bar's sum", () => barSum(doc)],
  ["timelineDoc", () => timelineDoc(doc)],
  ["resolved day", () => resolvedDay(doc)],
  ["shown tools", () => shownTools(doc)],
  ["hidden tools", () => hiddenToolIds(doc)],
  ["seats", () => readSeats(doc)],
  ["the place cards' rows", () => roomRows(doc)],
])("reading %s twice returns the same object", (_name, read) => {
  expect(read()).toBe(read());
});

test("a different document gets its own reading", () => {
  const other = migrate({ ...emptyKnotwork(), guests: { g2: { id: "g2" } } });
  expect(readGuests(other)).not.toBe(readGuests(doc));
  expect(Object.keys(readGuests(other))).toEqual(["g2"]);
});
