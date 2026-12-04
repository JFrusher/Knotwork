import { expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { changes } from "./since";

const job = (id: string, status: "todo" | "done") => ({ id, blockId: null, label: id, notes: "", teamId: null, personIds: [], status, dueOn: "" });
const guest = (id: string, rsvpStatus: string, assignedTableId: string | null = null) => ({ id, firstName: id, rsvpStatus, assignedTableId });
const wedding = (jobs: unknown[], guests: Record<string, unknown>) => {
  return migrate({ ...emptyKnotwork(), crew: { jobs }, guests });
};

it("says what changed in a few lines, and nothing when nothing did", () => {
  const before = wedding([job("a", "todo"), job("b", "todo")], { g1: guest("g1", "pending"), g2: guest("g2", "pending"), g3: guest("g3", "confirmed") });
  const now = wedding([job("a", "done"), job("b", "todo"), job("c", "todo")], {
    g1: guest("g1", "confirmed", "t1"),
    g2: guest("g2", "declined"),
    g4: guest("g4", "pending"),
  });
  expect(changes(before, now)).toEqual([
    "1 task ticked off",
    "1 new task on the checklist",
    "2 new replies: 1 yes, 1 no",
    "1 guest added",
    "1 guest taken off the list",
    "1 guest given a table",
  ]);
  expect(changes(now, now)).toEqual([]);
});
