import { expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { seatingFacts } from "./facts";

const doc = migrate({
  ...emptyKnotwork(),
  guests: {
    a: { id: "a", firstName: "Ann", groupId: "uni", assignedTableId: "t1", rsvpStatus: "confirmed" },
    b: { id: "b", firstName: "Bea", groupId: "uni", assignedTableId: "t2", rsvpStatus: "confirmed" },
    c: { id: "c", firstName: "Cal", groupId: "uni", assignedTableId: "t2", rsvpStatus: "confirmed" },
    d: { id: "d", firstName: "Dee", assignedTableId: null, rsvpStatus: "confirmed" },
  },
  seating: {
    groups: { uni: { id: "uni", name: "Uni friends" } },
    tables: { t1: { id: "t1", label: "Table 1", capacity: 4 }, t2: { id: "t2", label: "Table 2", capacity: 4 } },
  },
  seatingBrief: { pins: { a: "t1" } },
});
const codes = new Map([["a", "G1"], ["b", "G2"], ["c", "G3"], ["d", "G4"]]);
const facts = seatingFacts(doc, codes, (t) => t);

it("names guests only by code", () => {
  expect(facts.unplaced).toEqual(["G4"]);
  expect(JSON.stringify(facts)).not.toMatch(/Ann|Bea|Cal|Dee/);
});

it("lists a split group with how many tables it spans", () => {
  expect(facts.split).toEqual(["Uni friends: 2 tables"]);
});

it("says a table has a pin, and how full it is", () => {
  expect(facts.tables[0]).toEqual({ label: "Table 1", fill: "1/4", groups: ["Uni friends (1)"], note: "1 pinned here" });
  expect(facts.tables[1]!.note).toBeNull();
});

it("passes names through the cleaner", () => {
  expect(seatingFacts(doc, codes, () => "x").tables[0]!.label).toBe("x");
});
