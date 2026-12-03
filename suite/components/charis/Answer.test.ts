import { expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { mentioned } from "./Answer";

const doc = migrate({
  ...emptyKnotwork(),
  guests: {
    g1: { id: "g1", firstName: "Charis", lastName: "Smith", assignedTableId: "t1" },
    g2: { id: "g2", firstName: "Al", lastName: "" },
  },
  seating: { tables: { t1: { id: "t1", label: "Top table", capacity: 12 } } },
});

it("finds the guests and tables an answer names, in the order it names them", () => {
  const found = mentioned(doc, "Top table has room for Charis Smith.");
  expect(found.map((entry) => [entry.kind, entry.name])).toEqual([
    ["Table", "Top table"],
    ["Guest", "Charis Smith"],
  ]);
});

it("matches whole words only, and skips names too short to be sure of", () => {
  // "Al" is in "also", and two letters is too little to card anyone on.
  expect(mentioned(doc, "Charis Smithson also called.")).toEqual([]);
});
