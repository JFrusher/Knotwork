import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { assistantContext } from "./context";
import { DEFAULT_ALLOW, mayDo, within, type Allow } from "./allow";

const raw = {
  ...emptyKnotwork(),
  event: { date: "2027-06-12", coupleNames: "Alex & Sam", partners: ["Alex", "Sam"], venueName: "The Old Barn" },
  guests: {
    g1: { id: "g1", firstName: "Robin", lastName: "Ray", rsvpStatus: "confirmed", assignedTableId: "t1", groupId: "gr1" },
    g2: { id: "g2", firstName: "Kit", lastName: "Kaye", rsvpStatus: "pending", assignedTableId: null },
  },
  seating: {
    tables: { t1: { id: "t1", label: "Table 1", capacity: 8 } },
    groups: { gr1: { id: "gr1", name: "School" } },
    constraints: [{ id: "c1", kind: "apart", guestIds: ["g1", "g2"] }],
  },
  charis: { notes: [{ id: "n1", text: "Keep it small" }] },
};
const wedding = assistantContext(migrate(raw), raw, "2027-01-01").wedding;
const allow = (patch: Partial<Allow>): Allow => ({ ...DEFAULT_ALLOW, ...patch });
const off = (area: keyof Allow["reads"]) => allow({ reads: { ...DEFAULT_ALLOW.reads, [area]: false } });

describe("within", () => {
  it("sends everything by default, and hides nothing", () => {
    const sent = within(wedding, DEFAULT_ALLOW);
    expect(sent.hidden).toEqual([]);
    expect(sent.guests.rows).toEqual(wedding.guests.rows);
    expect(sent.notes).toEqual(wedding.notes);
  });

  it("sends no guest rows when guests are off, and says so", () => {
    const sent = within(wedding, off("guests"));
    expect(sent.guests.rows).toEqual([]);
    expect(sent.alone).toEqual([]);
    expect(sent.hidden).toEqual(["guests"]);
  });

  it("takes tables, rules and each guest's table and group out when seating is off", () => {
    const sent = within(wedding, off("seating"));
    expect(sent.tables).toEqual([]);
    expect(sent.constraints).toEqual([]);
    for (const row of sent.guests.rows) expect([row[4], row[5]]).toEqual([null, null]);
    // The guest list itself still goes.
    expect(sent.guests.rows.map((row) => row[0])).toEqual(wedding.guests.rows.map((row) => row[0]));
  });

  it("still sends what is left to do when only the website or the style is off: none of it is about them", () => {
    const some = { ...wedding, todo: [{ severity: "warn", what: "A guest has no table" }] as unknown as typeof wedding.todo };
    expect(within(some, off("website")).todo).toHaveLength(1);
    expect(within(some, off("style")).todo).toHaveLength(1);
    expect(within(some, off("money")).todo).toEqual([]);
  });

  it("empties money, checklist and the day when each is off, and drops the to-do list", () => {
    const sent = within(wedding, allow({ reads: { ...DEFAULT_ALLOW.reads, money: false, checklist: false, day: false } }));
    expect(sent.money).toEqual({ budget: null, committed: 0, paid: 0, stillToPay: 0, left: null, drinksEstimate: null, toPay: [], suppliers: [] });
    expect(sent.checklist.undated).toEqual([]);
    expect(sent.day).toEqual([]);
    expect(sent.ceremony).toEqual([]);
    expect(sent.todo).toEqual([]);
  });

  it("sends no notes when remembering is off", () => {
    expect(wedding.notes).toEqual(["Keep it small"]);
    expect(within(wedding, allow({ remember: false })).notes).toEqual([]);
  });
});

describe("mayDo", () => {
  it("offers nothing at Chat only", () => {
    expect(mayDo(allow({ level: "chat" }), "seat-unseated")).toBe(false);
  });

  it("offers changes at Nudges, but messages for others only at Full", () => {
    expect(mayDo(allow({ level: "nudges" }), "seat-unseated")).toBe(true);
    expect(mayDo(allow({ level: "nudges" }), "chase-list")).toBe(false);
    expect(mayDo(allow({ level: "full" }), "chase-list")).toBe(true);
  });

  it("offers no change to an area she may not change, or cannot read", () => {
    expect(mayDo(allow({ changes: { ...DEFAULT_ALLOW.changes, seating: false } }), "seat-unseated")).toBe(false);
    expect(mayDo(off("checklist"), "add-tasks")).toBe(false);
  });
});

it("drops what a job is linked to when any area it could name is off", () => {
  const job = { job: "Flowers", code: "J1", who: [], links: "at Table 4" };
  const wedding = { ...assistantContext(migrate(emptyKnotwork()), emptyKnotwork()).wedding, day: [{ time: "", what: "Meal", where: "", jobs: [job] }] };
  expect(within(wedding, DEFAULT_ALLOW).day[0]!.jobs[0]!.links).toBe("at Table 4");
  expect(within(wedding, { ...DEFAULT_ALLOW, reads: { ...DEFAULT_ALLOW.reads, seating: false } }).day[0]!.jobs[0]!.links).toBeUndefined();
});
