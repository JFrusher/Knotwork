import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { groupingReport } from "./grouping";

const guest = (id: string, over: Record<string, unknown> = {}) => [id, { id, firstName: id, rsvpStatus: "confirmed", ...over }] as const;
const doc = (guests: Array<readonly [string, unknown]>, seating: Record<string, unknown> = {}) =>
  migrate({ ...emptyKnotwork(), guests: Object.fromEntries(guests), seating });
const tables = (...capacities: number[]) => Object.fromEntries(capacities.map((c, i) => [`t${i}`, { id: `t${i}`, label: `T${i}`, capacity: c }]));
const groups = { uni: { id: "uni", name: "Uni" }, work: { id: "work", name: "Work" } };

describe("the grouping check", () => {
  it("finds a coming guest with no group, subgroup or family", () => {
    const d = doc([guest("a"), guest("b", { groupId: "uni" }), guest("d", { groupId: "uni" }), guest("c", { familyId: "f" })], { groups });
    expect(groupingReport(d)).toEqual([{ kind: "ungrouped", guestIds: ["a"] }]);
  });

  it("ignores a guest who declined, and a plus-one", () => {
    const d = doc([guest("a", { rsvpStatus: "declined" }), guest("b", { groupId: "uni" }), guest("c", { plusOneOf: "b" })], { groups });
    expect(groupingReport(d)).toEqual([{ kind: "singleton", groupId: "uni" }]);
  });

  it("finds a group bigger than the largest table", () => {
    const d = doc(Array.from({ length: 13 }, (_, i) => guest(`g${i}`, { groupId: "uni" })), { groups, tables: tables(10, 8) });
    expect(groupingReport(d)).toEqual([{ kind: "oversize", groupId: "uni", size: 13, tableSeats: 10 }]);
  });

  it("finds no oversize group when there are no tables", () => {
    const d = doc(Array.from({ length: 13 }, (_, i) => guest(`g${i}`, { groupId: "uni" })), { groups });
    expect(groupingReport(d)).toEqual([]);
  });

  it("finds a group of one", () => {
    const d = doc([guest("a", { groupId: "uni" }), guest("b", { groupId: "work" }), guest("c", { groupId: "work" })], { groups });
    expect(groupingReport(d)).toEqual([{ kind: "singleton", groupId: "uni" }]);
  });

  it("finds a subgroup whose parent group is gone", () => {
    const d = doc([guest("a", { groupId: "uni" }), guest("b", { groupId: "uni" })], { groups, subgroups: { s1: { id: "s1", name: "S1", parentGroupId: "gone" }, s2: { id: "s2", name: "S2", parentGroupId: "uni" }, s3: { id: "s3", name: "S3", parentGroupId: null } } });
    expect(groupingReport(d)).toEqual([{ kind: "orphan-subgroup", subgroupId: "s1" }]);
  });

  it("puts what matters most first", () => {
    const d = doc([guest("a"), guest("b", { groupId: "uni" }), ...Array.from({ length: 4 }, (_, i) => guest(`w${i}`, { groupId: "work" }))], { groups, tables: tables(3), subgroups: { s1: { id: "s1", name: "S1", parentGroupId: "gone" } } });
    expect(groupingReport(d).map((f) => f.kind)).toEqual(["ungrouped", "oversize", "orphan-subgroup", "singleton"]);
  });

  it("has no findings for a fully grouped wedding", () => {
    const d = doc([guest("a", { groupId: "uni" }), guest("b", { groupId: "uni" })], { groups, tables: tables(8) });
    expect(groupingReport(d)).toEqual([]);
  });
});
