import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { emptyTally, moved, placeOf, readTally, withPending } from "./tally";
import { noteEdit, noteMinutes, noteUndo, takePending } from "./tracker";
import { carried } from "@/lib/store/unhistoried";

describe("the tally", () => {
  it("reads an empty file as nothing and junk as nothing", () => {
    expect(readTally(migrate({}))).toEqual(emptyTally());
    expect(readTally(migrate({ tally: { minutes: "lots", undos: "7", byHour: [1, "x"] } })).undos).toBe(0);
  });

  it("adds what was counted to what was kept", () => {
    const kept = { ...emptyTally(), minutes: { seating: 10 }, undos: 2, days: ["2026-12-01"] };
    const more = { ...emptyTally(), minutes: { seating: 5, guests: 1 }, undos: 1, days: ["2026-12-01", "2026-12-02"] };
    const sum = withPending(kept, more);
    expect(sum.minutes).toEqual({ seating: 15, guests: 1 });
    expect(sum.undos).toBe(3);
    expect(sum.days).toEqual(["2026-12-01", "2026-12-02"]);
  });

  it("counts a seated guest moved to another table, and nobody else", () => {
    const before = { a: { assignedTableId: "t1" }, b: { assignedTableId: null }, c: { assignedTableId: "t2" } };
    const after = { a: { assignedTableId: "t3" }, b: { assignedTableId: "t1" }, c: { assignedTableId: "t2" } };
    expect(moved(before, after)).toEqual(["a"]);
    expect(moved(before, { a: { assignedTableId: null }, c: {} })).toEqual([]);
  });

  it("counts edits, moves, versions, undos and minutes, then starts again", () => {
    takePending();
    const before = { guests: { a: { assignedTableId: "t1" } }, seating: { snapshots: [] } };
    const after = { guests: { a: { assignedTableId: "t2" } }, seating: { snapshots: [{}] } };
    noteEdit(["guests", "seating", "tally"], before, after);
    noteUndo();
    noteMinutes("seating", 0.25, new Date(2026, 11, 1, 22, 5));
    const p = takePending();
    expect(p.edits).toEqual({ guests: 1, seating: 1 });
    expect(p.moves).toEqual({ a: 1 });
    expect(p.plans).toBe(1);
    expect(p.undos).toBe(1);
    expect(p.byHour[22]).toBe(0.25);
    expect(p.days).toEqual(["2026-12-01"]);
    expect(takePending()).toEqual(emptyTally());
  });

  it("is not given back by undo", () => {
    expect(carried({ tally: { undos: 9 } }, { tally: { undos: 1 }, guests: {} })).toEqual({ tally: { undos: 9 }, guests: {} });
  });

  it("names a place by its first path part", () => {
    expect(placeOf("/seating")).toBe("seating");
    expect(placeOf("/")).toBe("overview");
  });
});
