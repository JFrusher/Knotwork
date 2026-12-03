import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { offers, planAction } from "./actions";
import { readGuests, readSeating, readCrew } from "@/lib/model/slices";

const wedding = (extra: Record<string, unknown>) => {
  const raw = { ...emptyKnotwork(), ...extra } as Record<string, unknown>;
  return { raw, doc: migrate(raw) };
};

/** Apply a write plan and read the result back, as the store would. */
function applied(id: Parameters<typeof planAction>[0], raw: Record<string, unknown>) {
  const plan = planAction(id, migrate(raw));
  if (!plan || plan.kind !== "write") throw new Error(`no write plan for ${id}`);
  const next = { ...raw, ...Object.fromEntries(plan.slices(raw)) };
  return { plan, doc: migrate(next) };
}

const TABLES = {
  t1: { id: "t1", label: "Table 1", capacity: 3, assignedGuestIds: ["a", "b"] },
  t2: { id: "t2", label: "Table 2", capacity: 3, assignedGuestIds: ["c"] },
  top: { id: "top", label: "Top table", capacity: 10, designation: "top-table", assignedGuestIds: [] },
};
const GUESTS = {
  a: { id: "a", firstName: "Ann", groupId: "uni", assignedTableId: "t1", rsvpStatus: "confirmed" },
  b: { id: "b", firstName: "Bea", groupId: "uni", assignedTableId: "t1", rsvpStatus: "confirmed" },
  c: { id: "c", firstName: "Cal", groupId: "work", assignedTableId: "t2", rsvpStatus: "confirmed" },
};

describe("seat the unseated", () => {
  it("puts a guest with their group, and a plus-one with who they came with", () => {
    const { raw } = wedding({
      guests: {
        ...GUESTS,
        d: { id: "d", firstName: "Dee", groupId: "work", rsvpStatus: "confirmed" },
        e: { id: "e", firstName: "Eve", plusOneOf: "d", rsvpStatus: "confirmed" },
        f: { id: "f", firstName: "Fay", groupId: "uni", rsvpStatus: "declined" },
      },
      seating: { tables: TABLES, groups: { uni: { id: "uni", name: "Uni" }, work: { id: "work", name: "Work" } } },
    });
    const { plan, doc } = applied("seat-unseated", raw);
    const guests = readGuests(doc);
    expect(guests.d!.assignedTableId).toBe("t2");
    expect(guests.e!.assignedTableId).toBe("t2");
    expect(guests.f!.assignedTableId).toBeNull(); // not coming
    expect(plan.steps.map((s) => s.why)).toEqual(["with 1 from Work", "with the guest they're coming with"]);
    // The table and the guest agree, as Seating keeps them.
    expect(readSeating(doc).tables.t2!.assignedGuestIds).toEqual(["c", "d", "e"]);
  });

  it("leaves the wedding as it found it, so the same plan comes out twice", () => {
    const { doc } = wedding({
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", groupId: "work", rsvpStatus: "confirmed" } },
      seating: { tables: TABLES },
    });
    expect(planAction("seat-unseated", doc)!.steps).toHaveLength(1);
    expect(readGuests(doc).d!.assignedTableId).toBeNull();
    expect(planAction("seat-unseated", doc)!.steps).toHaveLength(1);
  });

  it("never seats someone with a guest they must be kept apart from", () => {
    const { raw } = wedding({
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", groupId: "uni", rsvpStatus: "confirmed" } },
      seating: { tables: { ...TABLES, t1: { ...TABLES.t1, capacity: 4 } }, constraints: [{ id: "x", kind: "apart", guestIds: ["d", "a"], note: "" }] },
    });
    expect(readGuests(applied("seat-unseated", raw).doc).d!.assignedTableId).not.toBe("t1");
  });

  it("says who it could not place rather than squeezing them in", () => {
    const { raw } = wedding({
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", rsvpStatus: "confirmed" } },
      seating: { tables: { t1: { ...TABLES.t1, capacity: 2 } } },
    });
    const plan = planAction("seat-unseated", migrate(raw))!;
    expect(plan.steps).toEqual([{ name: "Dee", to: null, why: "no table has a free seat", table: undefined }]);
    expect(offers(migrate(raw))).toEqual([]);
  });
});

describe("sort out clashes", () => {
  it("moves one of a pair kept apart to another table", () => {
    const { raw } = wedding({ guests: GUESTS, seating: { tables: TABLES, constraints: [{ id: "x", kind: "apart", guestIds: ["a", "b"], note: "" }] } });
    const { plan, doc } = applied("separate-clashes", raw);
    const guests = readGuests(doc);
    expect(guests.a!.assignedTableId).toBe("t1");
    expect(guests.b!.assignedTableId).not.toBe("t1");
    // The step names the table it lights on the floor plan: where they went.
    expect(plan.steps[0]!.table?.id).toBe(guests.b!.assignedTableId);
  });
});

describe("crew the jobs", () => {
  it("gives each job to someone free then, with the least to do", () => {
    const { raw } = wedding({
      crew: {
        people: [{ id: "p1", name: "Pat" }, { id: "p2", name: "Sam" }],
        jobs: [
          { id: "j0", blockId: "b1", label: "Ushers", personIds: ["p1"] },
          { id: "j1", blockId: "b1", label: "Guest book", personIds: [] },
          { id: "j2", blockId: "b2", label: "Rings", personIds: [] },
        ],
      },
    });
    const { plan, doc } = applied("crew-jobs", raw);
    const jobs = readCrew(doc).jobs;
    expect(jobs.find((j) => j.id === "j1")!.personIds).toEqual(["p2"]); // Pat is busy in b1
    expect(jobs.find((j) => j.id === "j2")!.personIds).toEqual(["p1"]); // Sam has one now, Pat one: first free
    expect(plan.steps.map((s) => s.to)).toEqual(["Sam", "Pat"]);
  });
});

describe("lists", () => {
  it("copies dietary needs by table, in the guests' own words", () => {
    const { doc } = wedding({
      guests: { a: { id: "a", firstName: "Ann", lastName: "Lee", dietary: "vegetarian", dietaryRaw: "no fish either", assignedTableId: "t1" } },
      seating: { tables: { t1: TABLES.t1 } },
    });
    const plan = planAction("caterer-list", doc)!;
    expect(plan.kind === "copy" && plan.text).toBe("Dietary requirements (1)\n\nTable 1: Ann Lee — Vegetarian (no fish either)");
  });
});
