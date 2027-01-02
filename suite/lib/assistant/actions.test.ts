import { describe, expect, it } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { aloneAtTables, offerIn, offers, ON_REQUEST, pinsFor, planAction } from "./actions";
import { readGuests, readSeating, readCrew } from "@/lib/model/slices";
import { solve, solveAnnealed } from "@jfrusher/knotwork/seating";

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

const seatingOf = (doc: ReturnType<typeof migrate>, id: string) => readSeating(doc).tables[readGuests(doc)[id]!.assignedTableId!]!.label;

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

describe("clear the seating", () => {
  it("takes everyone off their table, keeps a snapshot, and offers nothing when nobody is seated", () => {
    const { raw } = wedding({ guests: GUESTS, seating: { tables: TABLES } });
    const { plan, doc } = applied("clear-seating", raw);
    expect(Object.values(readGuests(doc)).every((g) => g.assignedTableId === null)).toBe(true);
    expect(Object.values(readSeating(doc).tables).every((t) => t.assignedGuestIds.length === 0)).toBe(true);
    expect(plan.steps).toHaveLength(3);
    expect((doc.seating as { snapshots: Array<{ name: string }> }).snapshots[0]!.name).toBe("Before Charis unseated everyone");
    expect(planAction("clear-seating", migrate({ ...raw, ...Object.fromEntries(plan.slices(raw)) }))).toBeNull();
  });
});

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
    expect(plan.steps.map((s) => s.why)).toEqual(["with their plus-one", "with the guest they're coming with"]);
    // The table and the guest agree, as Seating keeps them.
    expect(readSeating(doc).tables.t2!.assignedGuestIds).toEqual(["c", "d", "e"]);
  });

  it("seats an unseated guest at their pin", () => {
    const { raw } = wedding({
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", groupId: "uni", rsvpStatus: "confirmed" } },
      seating: { tables: TABLES },
      seatingBrief: { pins: { d: "t2" } },
    });
    const { plan, doc } = applied("seat-unseated", raw);
    expect(readGuests(doc).d!.assignedTableId).toBe("t2");
    expect(plan.steps[0]!.why).toBe("pinned here");
  });

  it("does not keep a pin beside someone the guest must be kept apart from", () => {
    const { raw } = wedding({
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", groupId: "uni", rsvpStatus: "confirmed" } },
      seating: { tables: TABLES, constraints: [{ id: "x", kind: "apart", guestIds: ["c", "d"], note: "" }] },
      seatingBrief: { pins: { d: "t2" } },
    });
    const { plan, doc } = applied("seat-unseated", raw);
    expect(readGuests(doc).d!.assignedTableId).not.toBe("t2");
    expect(plan.steps[0]!.why).not.toBe("pinned here");
  });

  it("never moves anyone who already has a seat", () => {
    const { raw, doc } = wedding({
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", groupId: "uni", rsvpStatus: "confirmed" } },
      seating: { tables: TABLES },
    });
    const after = readGuests(applied("seat-unseated", raw).doc);
    for (const id of ["a", "b", "c"]) expect(after[id]!.assignedTableId).toBe(readGuests(doc)[id]!.assignedTableId);
    expect(after.d!.assignedTableId).not.toBeNull();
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
    expect(plan.steps).toEqual([{ key: "d", name: "Dee", guestId: "d", to: null, why: "no table has a free seat", table: undefined }]);
    expect(offers(migrate(raw)).filter((o) => !ON_REQUEST.has(o.id))).toEqual([]);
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

  it("follows a guest it has moved, so chained together rules end at one table", () => {
    const { raw } = wedding({
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", assignedTableId: "top", rsvpStatus: "confirmed" } },
      seating: {
        tables: { ...TABLES, t1: { ...TABLES.t1, capacity: 4 } },
        constraints: [
          { id: "x", kind: "together", guestIds: ["a", "c"], note: "" },
          { id: "y", kind: "together", guestIds: ["c", "d"], note: "" },
        ],
      },
    });
    const { doc } = applied("separate-clashes", raw);
    const guests = readGuests(doc);
    expect(guests.c!.assignedTableId).toBe("t1");
    expect(guests.d!.assignedTableId).toBe("t1");
  });

  it("shows a guest two rules move once, where they end up", () => {
    const { raw } = wedding({
      guests: { ...GUESTS, e: { id: "e", firstName: "Eve", assignedTableId: "t3", rsvpStatus: "confirmed" } },
      seating: {
        tables: { ...TABLES, t3: { id: "t3", label: "Table 3", capacity: 3, assignedGuestIds: ["e"] } },
        constraints: [
          { id: "x", kind: "together", guestIds: ["a", "c"], note: "" },
          { id: "y", kind: "together", guestIds: ["e", "c"], note: "" },
        ],
      },
    });
    const { plan, doc } = applied("separate-clashes", raw);
    expect(plan.steps.map((step) => [step.key, step.to])).toEqual([["c", "Table 3"]]);
    expect(readGuests(doc).c!.assignedTableId).toBe("t3");
  });

  it("will not sit someone with a guest they must be kept apart from to keep a together rule", () => {
    const { raw } = wedding({
      guests: GUESTS,
      seating: {
        tables: TABLES,
        constraints: [
          { id: "x", kind: "apart", guestIds: ["c", "b"], note: "" },
          { id: "y", kind: "together", guestIds: ["a", "c"], note: "" },
        ],
      },
    });
    const plan = planAction("separate-clashes", migrate(raw))!;
    expect(plan.steps).toEqual([expect.objectContaining({ guestId: "c", to: null })]);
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

  it("counts someone busy in a part of the day that overlaps, not only the same one", () => {
    const { raw } = wedding({
      timeline: {
        blocks: [
          { id: "b1", label: "Drinks", anchorMin: 840, durationMin: 60 },
          { id: "b2", label: "Photos", anchorMin: 870, durationMin: 60, lane: "Photos" },
          { id: "b3", label: "Dinner", anchorMin: 1140, durationMin: 60 },
        ],
      },
      crew: {
        people: [{ id: "p1", name: "Pat" }, { id: "p2", name: "Sam" }, { id: "p3", name: "Jo" }],
        jobs: [
          { id: "j0", blockId: "b1", label: "Ushers", personIds: ["p1"] },
          { id: "j1", blockId: "b1", label: "Bar", personIds: ["p2"] },
          { id: "j3", blockId: "b3", label: "Speeches", personIds: ["p3"] },
          { id: "j2", blockId: "b2", label: "Rings", personIds: [] },
        ],
      },
    });
    expect(planAction("crew-jobs", migrate(raw))!.steps.map((s) => s.to)).toEqual(["Jo"]);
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

describe("steered by the conversation", () => {
  it("reads an offer, and the tables she was asked to use", () => {
    expect(offerIn("Done. [[action:caterer-list]]")).toEqual({ id: "caterer-list", pins: [] });
    expect(offerIn("[[action:seat-unseated|G2>Table 2| G9 > Top table ]]")).toEqual({
      id: "seat-unseated",
      pins: [["G2", "Table 2"], ["G9", "Top table"]],
    });
    expect(offerIn("[[action:launch-rockets]]")).toBeNull();
  });

  it("seats someone where they were asked, when there is room, and otherwise by judgement", () => {
    const { doc } = wedding({
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", groupId: "work", rsvpStatus: "confirmed" } },
      seating: { tables: { ...TABLES, t1: { ...TABLES.t1, capacity: 2 } } },
    });
    const ids = { G4: "d" };
    const asked = planAction("seat-unseated", doc, { pins: pinsFor(doc, ids, [["G4", "top table"]]) })!;
    expect(asked.steps[0]).toMatchObject({ to: "Top table", why: "where you asked" });
    // Table 1 is full: she says where they went instead.
    const full = planAction("seat-unseated", doc, { pins: pinsFor(doc, ids, [["G4", "Table 1"]]) })!;
    expect(full.steps[0]!.to).toBe("Table 2");
    expect(pinsFor(doc, ids, [["G99", "Table 1"], ["G4", "Table 99"]])).toEqual({});
  });

  it("writes her message to each guest yet to reply by name, with their email ready", () => {
    const { doc } = wedding({
      guests: {
        a: { id: "a", firstName: "Ann", lastName: "Lee", email: "ann@example.com", rsvpStatus: "pending" },
        b: { id: "b", firstName: "Robert", knownAs: "Bob", rsvpStatus: "pending" },
        c: { id: "c", firstName: "Cal", rsvpStatus: "confirmed" },
      },
    });
    const plan = planAction("chase-list", doc, { draft: "Hi {name}, can you make it?" })!;
    expect(plan.kind === "copy" && plan.text).toBe(
      `To Ann Lee <ann@example.com>\n\nHi Ann, can you make it?\n\n---\n\nTo ${plan.steps[1]!.name}\n\nHi Bob, can you make it?`,
    );
    expect(plan.steps[0]!.reach!.map((r) => r.via)).toEqual(["email"]);
    expect(plan.steps[0]!.reach![0]!.href).toContain("mailto:ann@example.com");
    expect(decodeURIComponent(plan.steps[0]!.reach![0]!.href)).toContain("Hi Ann, can you make it?");
    // No email: a text or a WhatsApp, written, for them to pick Bob in their phone.
    expect(plan.steps[1]!.reach!.map((r) => r.via)).toEqual(["text", "whatsapp"]);
    expect(decodeURIComponent(plan.steps[1]!.reach![0]!.href)).toBe("sms:?&body=Hi Bob, can you make it?");
    // Without a message to send, it is the plain list.
    expect(planAction("chase-list", doc)!.title).toBe("Copy the 2 households still to reply");
  });
});

describe("keep company", () => {
  const groups = { uni: { id: "uni", name: "Uni" }, work: { id: "work", name: "Work" } };

  it("moves a guest who knows nobody at their table to their own people, and says who cannot be helped", () => {
    const { raw, doc } = wedding({
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", groupId: "uni", assignedTableId: "t2", rsvpStatus: "confirmed" } },
      seating: { tables: { ...TABLES, t2: { ...TABLES.t2, assignedGuestIds: ["c", "d"] } }, groups },
    });
    expect(aloneAtTables(doc).map((g) => g.id).sort()).toEqual(["c", "d"]);
    const { plan, doc: after } = applied("keep-company", raw);
    expect(readGuests(after).d!.assignedTableId).toBe("t1");
    expect(plan.steps.map((s) => [s.name, s.to, s.why])).toEqual([
      ["Cal", null, "knows nobody at Table 2, and no table with their people has room"],
      ["Dee", "Table 1", "with 2 from Uni"],
    ]);
  });

  it("swaps a guest into their people's full table with someone there who has no links, and moves nobody who has", () => {
    const g = (id: string, over: Record<string, unknown>) => [id, { id, firstName: id, rsvpStatus: "confirmed", ...over }] as const;
    const { raw, doc } = wedding({
      guests: Object.fromEntries([
        g("a", { groupId: "uni", assignedTableId: "t1" }),
        g("b", { groupId: "uni", assignedTableId: "t1" }),
        g("x", { assignedTableId: "t1" }),
        g("c", { groupId: "uni", assignedTableId: "t2" }),
        g("y", { assignedTableId: "t2" }),
      ]),
      seating: {
        tables: { t1: { id: "t1", label: "Table 1", capacity: 3, assignedGuestIds: ["a", "b", "x"] }, t2: { id: "t2", label: "Table 2", capacity: 3, assignedGuestIds: ["c", "y"] } },
        groups,
      },
    });
    expect(aloneAtTables(doc).map((x) => x.id)).toEqual(["c"]);
    const { plan, doc: after } = applied("keep-company", raw);
    expect(plan.steps.map((s) => [s.name, s.to])).toEqual([["c", "Table 1"], ["x", "Table 2"]]);
    expect(Object.fromEntries(Object.values(readGuests(after)).map((x) => [x.id, x.assignedTableId]))).toEqual({ a: "t1", b: "t1", x: "t2", c: "t1", y: "t2" });
    expect(aloneAtTables(after)).toEqual([]);
  });

  it("never swaps out or moves a pinned guest", () => {
    const g = (id: string, over: Record<string, unknown>) => [id, { id, firstName: id, rsvpStatus: "confirmed", ...over }] as const;
    const base = {
      guests: Object.fromEntries([
        g("a", { groupId: "uni", assignedTableId: "t1" }),
        g("b", { groupId: "uni", assignedTableId: "t1" }),
        g("x", { assignedTableId: "t1" }),
        g("c", { groupId: "uni", assignedTableId: "t2" }),
        g("y", { assignedTableId: "t2" }),
      ]),
      seating: {
        tables: { t1: { id: "t1", label: "Table 1", capacity: 3, assignedGuestIds: ["a", "b", "x"] }, t2: { id: "t2", label: "Table 2", capacity: 3, assignedGuestIds: ["c", "y"] } },
        groups,
      },
    };
    // x is the only guest at Table 1 free to swap, and is pinned there: no one is helped.
    expect(planAction("keep-company", wedding({ ...base, seatingBrief: { pins: { x: "t1" } } }).doc)?.steps.filter((s) => s.to) ?? []).toEqual([]);
    // c is pinned at Table 2: they are not moved to their people either.
    expect(planAction("keep-company", wedding({ ...base, seatingBrief: { pins: { c: "t2" } } }).doc)).toBeNull();
    expect(planAction("keep-company", wedding(base).doc)!.steps.filter((s) => s.to)).toHaveLength(2);
  });

  it("gives each guest one step and one place, though two lonely guests would swap with the same one", () => {
    const g = (id: string, over: Record<string, unknown>) => [id, { id, firstName: id, rsvpStatus: "confirmed", ...over }] as const;
    // a (family) needs b's table, c (group) needs u's table: and the only guest free to swap at either is x.
    const { raw } = wedding({
      guests: Object.fromEntries([
        g("a", { familyId: "f", assignedTableId: "t1" }),
        g("u", { groupId: "uni", assignedTableId: "t1" }),
        g("b", { familyId: "f", assignedTableId: "t2" }),
        g("x", { assignedTableId: "t2" }),
        g("c", { groupId: "uni", assignedTableId: "t3" }),
      ]),
      seating: {
        tables: {
          t1: { id: "t1", label: "Table 1", capacity: 2, assignedGuestIds: ["a", "u"] },
          t2: { id: "t2", label: "Table 2", capacity: 2, assignedGuestIds: ["b", "x"] },
          t3: { id: "t3", label: "Table 3", capacity: 1, assignedGuestIds: ["c"] },
        },
        groups,
        families: { f: { id: "f", name: "Fox", colour: "#000", memberIds: ["a", "b"], parentGroupId: null, parentSubgroupId: null } },
      },
    });
    const { plan, doc: after } = applied("keep-company", raw);
    const keys = plan.steps.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of plan.steps.filter((s) => s.to)) expect(s.to).toBe(seatingOf(after, s.key));
  });

  it("leaves a guest pinned to a full table unseated, with why, rather than seating them by judgement", () => {
    const { doc } = wedding({
      guests: {
        a: { id: "a", firstName: "Ann", rsvpStatus: "confirmed", assignedTableId: "t1" },
        b: { id: "b", firstName: "Bea", rsvpStatus: "confirmed", assignedTableId: null },
      },
      seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 1, assignedGuestIds: ["a"] }, t2: { id: "t2", label: "Table 2", capacity: 2, assignedGuestIds: [] } } },
      seatingBrief: { pins: { b: "t1" } },
    });
    const plan = planAction("seat-unseated", doc)!;
    expect(plan.steps.map((s) => [s.name, s.to, s.why])).toEqual([["Bea", null, "pinned to Table 1, which has no free seat"]]);
  });

  it("does not count a table's guests who are not coming as company", () => {
    const g = (id: string, over: Record<string, unknown>) => [id, { id, firstName: id, rsvpStatus: "confirmed", ...over }] as const;
    const { raw } = wedding({
      guests: Object.fromEntries([
        g("a", { groupId: "uni", assignedTableId: "t1", rsvpStatus: "declined" }),
        g("b", { groupId: "uni", assignedTableId: "t1", rsvpStatus: "declined" }),
        g("d", { groupId: "uni", assignedTableId: "t2" }),
        g("c", { groupId: "uni", assignedTableId: "t3" }),
      ]),
      seating: {
        tables: {
          t1: { id: "t1", label: "Table 1", capacity: 3, assignedGuestIds: ["a", "b"] },
          t2: { id: "t2", label: "Table 2", capacity: 3, assignedGuestIds: ["d"] },
          t3: { id: "t3", label: "Table 3", capacity: 3, assignedGuestIds: ["c"] },
        },
        groups,
      },
    });
    const { doc: after } = applied("keep-company", raw);
    expect(aloneAtTables(after)).toEqual([]);
  });

  it("finds them their people at an ordinary table, though their plus-one is on the top table", () => {
    const { raw } = wedding({
      guests: {
        ...GUESTS,
        d: { id: "d", firstName: "Dee", groupId: "uni", plusOneOf: "q", assignedTableId: "t2", rsvpStatus: "confirmed" },
        q: { id: "q", firstName: "Quin", assignedTableId: "top", rsvpStatus: "confirmed" },
      },
      seating: { tables: { ...TABLES, t2: { ...TABLES.t2, assignedGuestIds: ["c", "d"] }, top: { ...TABLES.top, assignedGuestIds: ["q"] } }, groups },
    });
    const { plan, doc: after } = applied("keep-company", raw);
    expect(plan.steps.find((s) => s.key === "d")).toMatchObject({ to: "Table 1", why: "with 2 from Uni" });
    expect(readGuests(after).d!.assignedTableId).toBe("t1");
  });

  it("counts sitting with the couple as company, even at a table nobody marked as theirs", () => {
    const { doc } = wedding({
      event: { ...emptyKnotwork().event, partners: ["Alex", "Sam"] },
      guests: {
        alex: { id: "alex", firstName: "Alex", lastName: "Morgan", familyId: "morgans", assignedTableId: "t2", rsvpStatus: "confirmed" },
        best: { id: "best", firstName: "Raff", groupId: "uni", assignedTableId: "t2", rsvpStatus: "confirmed" },
      },
      seating: { tables: TABLES, groups },
    });
    expect(aloneAtTables(doc)).toEqual([]);
  });

  it("leaves the top table, and guests the wedding says nothing about", () => {
    const { doc } = wedding({
      guests: {
        a: { id: "a", firstName: "Ann", groupId: "uni", assignedTableId: "top", rsvpStatus: "confirmed" },
        z: { id: "z", firstName: "Zed", assignedTableId: "t2", rsvpStatus: "confirmed" },
      },
      seating: { tables: TABLES, groups },
    });
    expect(aloneAtTables(doc)).toEqual([]);
    expect(planAction("keep-company", doc)).toBeNull();
  });
});

describe("add tasks", () => {
  it("adds what Charis drafted to the checklist, dated where the date is real, once each", () => {
    const { raw, doc } = wedding({
      crew: { jobs: [{ id: "j1", blockId: null, label: "Order the cake", notes: "", teamId: null, personIds: [], status: "todo", dueOn: "" }] },
    });
    const plan = planAction("add-tasks", doc, {
      tasks: [
        ["Book the florist", "2027-03-01"],
        ["book the florist", "2027-03-02"],
        ["Taste the menu", "2027-02-30"],
        ["order the cake", "2027-01-01"],
        ["  ", "2027-01-01"],
      ],
    });
    if (!plan || plan.kind !== "write") throw new Error("no plan");
    expect(plan.steps.map((s) => [s.name, s.why])).toEqual([
      ["Book the florist", "by 1 March 2027"],
      ["Taste the menu", "no date yet"],
    ]);
    const tasks = readCrew(migrate({ ...raw, ...Object.fromEntries(plan.slices(raw)) })).jobs.map((j) => [j.label, j.dueOn]);
    expect(tasks).toEqual([["Order the cake", ""], ["Book the florist", "2027-03-01"], ["Taste the menu", ""]]);
  });

  it("is never offered unasked: Charis has to draft the tasks", () => {
    expect(planAction("add-tasks", wedding({}).doc)).toBeNull();
  });
});

describe("ticking off tasks", () => {
  const job = (id: string, label: string, status: "todo" | "done", dueOn = "") => ({ id, blockId: null, label, notes: "", teamId: null, personIds: [], status, dueOn });

  it("ticks off the open tasks named, by their words, and nothing else", () => {
    const { raw, doc } = wedding({
      crew: { jobs: [job("j1", "Book the florist", "todo", "2027-02-01"), job("j2", "Choose a colour palette", "todo"), job("j3", "Order the cake", "done")] },
    });
    const plan = planAction("tick-tasks", doc, { tasks: [["book the florist", ""], ["Order the cake", ""], ["Hire a yacht", ""]] });
    if (!plan || plan.kind !== "write") throw new Error("no plan");
    expect(plan.steps.map((s) => [s.name, s.why])).toEqual([["Book the florist", "was due 1 February 2027"]]);
    const status = readCrew(migrate({ ...raw, ...Object.fromEntries(plan.slices(raw)) })).jobs.map((j) => [j.label, j.status]);
    expect(status).toEqual([["Book the florist", "done"], ["Choose a colour palette", "todo"], ["Order the cake", "done"]]);
  });

  it("is on offer while a task is open, and is nothing without a task named", () => {
    const { doc } = wedding({ crew: { jobs: [job("j1", "Book the florist", "todo")] } });
    expect(offers(doc).map((o) => o.id)).toContain("tick-tasks");
    // Only when they say a task is done: never one Charis noticed on her own.
    expect(ON_REQUEST.has("tick-tasks")).toBe(true);
    expect(planAction("tick-tasks", doc)).toBeNull();
    expect(offers(wedding({ crew: { jobs: [job("j1", "Book the florist", "done")] } }).doc).map((o) => o.id)).not.toContain("tick-tasks");
  });

  it("reads a task named with nothing after it", () => {
    expect(offerIn("[[action:tick-tasks|Book the florist|Choose a colour palette]]")!.pins).toEqual([["Book the florist", ""], ["Choose a colour palette", ""]]);
  });
});

describe("leaving steps out", () => {
  it("makes the plan again without the guests the person unticked, and the rest still land", () => {
    const { raw, doc } = wedding({
      guests: {
        ...GUESTS,
        d: { id: "d", firstName: "Dee", groupId: "work", rsvpStatus: "confirmed" },
        e: { id: "e", firstName: "Eve", groupId: "uni", rsvpStatus: "confirmed" },
      },
      seating: { tables: TABLES },
    });
    expect(planAction("seat-unseated", doc)!.steps.map((s) => s.key)).toEqual(["d", "e"]);
    const plan = planAction("seat-unseated", doc, { leave: ["d"] })!;
    expect(plan.steps.map((s) => s.key)).toEqual(["e"]);
    if (plan.kind !== "write") throw new Error("a write plan");
    const guests = readGuests(migrate({ ...raw, ...Object.fromEntries(plan.slices(raw)) }));
    expect(guests.d!.assignedTableId).toBeNull();
    expect(guests.e!.assignedTableId).toBe("t1");
    // Everything left out is no plan at all.
    expect(planAction("seat-unseated", doc, { leave: ["d", "e"] })).toBeNull();
  });
});

describe("seat everyone again", () => {
  it("seats families and groups together from an empty room, keeps the top table, and gives a reason for each", () => {
    const { raw, doc } = wedding({
      event: { ...emptyKnotwork().event, partners: ["Alex", "Sam"] },
      guests: {
        alex: { id: "alex", firstName: "Alex", assignedTableId: "top", rsvpStatus: "confirmed" },
        // Scattered: each family split across the two tables.
        a: { id: "a", firstName: "Ann", familyId: "lee", assignedTableId: "t1", rsvpStatus: "confirmed" },
        b: { id: "b", firstName: "Bea", familyId: "kim", assignedTableId: "t1", rsvpStatus: "confirmed" },
        c: { id: "c", firstName: "Cal", familyId: "lee", assignedTableId: "t2", rsvpStatus: "confirmed" },
        d: { id: "d", firstName: "Dee", familyId: "kim", assignedTableId: "t2", rsvpStatus: "confirmed" },
        e: { id: "e", firstName: "Eve", plusOneOf: "a", rsvpStatus: "confirmed" },
      },
      seating: {
        tables: {
          t1: { id: "t1", label: "Table 1", capacity: 3, assignedGuestIds: ["a", "b"] },
          t2: { id: "t2", label: "Table 2", capacity: 3, assignedGuestIds: ["c", "d"] },
          top: { id: "top", label: "Top table", capacity: 4, designation: "top-table", assignedGuestIds: ["alex"] },
        },
      },
    });
    const plan = planAction("reseat-all", doc)!;
    expect(plan.steps).toHaveLength(5);
    expect(plan.steps.every((step) => step.to && step.why)).toBe(true);
    const { doc: after } = applied("reseat-all", raw);
    const at = (id: string) => readGuests(after)[id]!.assignedTableId;
    expect(at("alex")).toBe("top");
    expect(at("a")).toBe(at("c"));
    expect(at("a")).toBe(at("e"));
    expect(at("b")).toBe(at("d"));
    expect(at("a")).not.toBe(at("b"));
    // The couple's table, even one not marked as the top table, is not where new people go.
    const { doc: unmarked } = applied("reseat-all", {
      ...raw,
      guests: { ...(raw.guests as object), m: { id: "m", firstName: "Mo", groupId: "uni", assignedTableId: "top", rsvpStatus: "confirmed" }, n: { id: "n", firstName: "Nia", groupId: "uni", assignedTableId: "t1", rsvpStatus: "confirmed" } },
      seating: { ...(raw.seating as object), tables: { ...(raw.seating as { tables: object }).tables, top: { id: "top", label: "Top table", capacity: 4, designation: null, assignedGuestIds: ["alex", "m"] } } },
    });
    expect(readGuests(unmarked).n!.assignedTableId).not.toBe("top");
    // Never news: it is always possible, so it is not something Charis noticed.
    expect(offers(doc).map((o) => o.id)).toContain("reseat-all");
  });
});

describe("seat everyone again", () => {
  const four = (group: string, tables: string[]) => tables.map((t, i) => [`${group}${i}`, { id: `${group}${i}`, firstName: `${group}${i}`, groupId: group, assignedTableId: t, rsvpStatus: "confirmed" }] as const);

  it("brings a group that fits one table onto one table", () => {
    const guests = Object.fromEntries([...four("x", ["t1", "t2", "t1", "t2"]), ...four("y", ["t2", "t3", "t3", "t2"])]);
    const seatsOf = (...ids: string[]) => ids;
    const tables = Object.fromEntries(["t1", "t2", "t3"].map((id) => [id, { id, label: id, capacity: 4, assignedGuestIds: seatsOf(...Object.values(guests).filter((g) => g.assignedTableId === id).map((g) => g.id)) }]));
    const { raw } = wedding({ guests, seating: { tables, groups: { x: { id: "x", name: "X" }, y: { id: "y", name: "Y" } } } });
    const after = readGuests(applied("reseat-all", raw).doc);
    expect(new Set(["x0", "x1", "x2", "x3"].map((id) => after[id]!.assignedTableId)).size).toBe(1);
    expect(new Set(["y0", "y1", "y2", "y3"].map((id) => after[id]!.assignedTableId)).size).toBe(1);
  });

  it("keeps a pinned guest at their pinned table, and ignores a pin to a table that is gone", () => {
    const guests = Object.fromEntries([...four("x", ["t1", "t2", "t1", "t2"]), ...four("y", ["t2", "t3", "t3", "t2"])]);
    const tables = Object.fromEntries(["t1", "t2", "t3"].map((id) => [id, { id, label: id, capacity: 4, assignedGuestIds: Object.values(guests).filter((g) => g.assignedTableId === id).map((g) => g.id) }]));
    const { raw } = wedding({ guests, seating: { tables }, seatingBrief: { pins: { x0: "t3", y0: "gone" } } });
    const { plan, doc } = applied("reseat-all", raw);
    expect(readGuests(doc).x0!.assignedTableId).toBe("t3");
    expect(plan.steps.find((s) => s.key === "x0")!.why).toBe("pinned here");
    expect(readGuests(doc).y0!.assignedTableId).not.toBeNull();
  });

  it("keeps a snapshot of the plan as it was, ahead of the ones already there", () => {
    const guests = Object.fromEntries([...four("x", ["t1", "t2", "t1", "t2"]), ...four("y", ["t2", "t3", "t3", "t2"])]);
    const tables = Object.fromEntries(["t1", "t2", "t3"].map((id) => [id, { id, label: id, capacity: 4, assignedGuestIds: Object.values(guests).filter((g) => g.assignedTableId === id).map((g) => g.id) }]));
    const { raw } = wedding({ guests, seating: { tables, snapshots: [{ id: "old", name: "Mine", savedAt: "2026-01-01", state: {} }] } });
    const { doc } = applied("reseat-all", raw);
    const snapshots = (doc.seating as { snapshots: Array<{ name: string; state: { guests: Record<string, { assignedTableId: string }> } }> }).snapshots;
    expect(snapshots.map((x) => x.name)).toEqual(["Before Charis re-seated", "Mine"]);
    expect(snapshots[0]!.state.guests["x1"]!.assignedTableId).toBe("t2");
  });
});

describe("trying another plan", () => {
  // Eight guests, four a-side and four b-side, to two tables of four: by default sides sit together, mixing sides splits them.
  const eight = () =>
    wedding({
      guests: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`g${i}`, { id: `g${i}`, firstName: `G${i}`, side: i < 4 ? "a" : "b", rsvpStatus: "confirmed" }])),
      seating: { tables: { t1: { id: "t1", label: "T1", capacity: 4, x: 0, y: 0, assignedGuestIds: [] }, t2: { id: "t2", label: "T2", capacity: 4, x: 300, y: 0, assignedGuestIds: [] } } },
    });
  const sidesAt = (doc: ReturnType<typeof migrate>, steer?: Parameters<typeof planAction>[2]) => {
    const at = new Map<string, Set<string>>();
    for (const step of planAction("seat-unseated", doc, steer)!.steps) at.set(step.to!, (at.get(step.to!) ?? new Set()).add(readGuests(doc)[step.guestId!]!.side));
    return [...at.values()].map((sides) => sides.size);
  };

  it("a steered emphasis changes the plan for one run and saves nothing", () => {
    const { raw, doc } = eight();
    expect(sidesAt(doc)).toEqual([1, 1]);
    expect(sidesAt(doc, { emphasis: "mix-sides" })).toEqual([2, 2]);
    expect(raw["seatingBrief"]).toEqual({});
    expect(sidesAt(doc)).toEqual([1, 1]);
  });
});

it("asks a household once, with their own reply link under her words", () => {
  const { doc } = wedding({
    guests: {
      a: { id: "a", firstName: "Ann", lastName: "Lee", rsvpStatus: "pending", familyId: "f1" },
      b: { id: "b", firstName: "Bea", lastName: "Lee", email: "bea@example.com", rsvpStatus: "pending", familyId: "f1" },
      c: { id: "c", firstName: "Cal", rsvpStatus: "pending", rsvpAt: "2027-01-01T00:00:00Z" },
    },
  });
  const plan = planAction("chase-list", doc, { draft: "Hi {name}, can you make it?", replyLink: (members) => `https://example.test/rsvp#h=${members[0]!.familyId}` })!;
  // One message, to the one with an email; Cal has answered "can't say yet" and is left be.
  expect(plan.steps.map((step) => [step.key, step.name, step.outgoing?.body])).toEqual([["f1", "Ann Lee and Bea Lee", "Hi Ann and Bea, can you make it?\n\nhttps://example.test/rsvp#h=f1"]]);
});

it("does not chase a reply that is waiting to be added, and does chase a plus-one of their own", () => {
  const doc = migrate({
    ...emptyKnotwork(),
    guests: {
      a: { id: "a", firstName: "Ann", rsvpStatus: "pending" },
      b: { id: "b", firstName: "Bo", rsvpStatus: "confirmed" },
      c: { id: "c", firstName: "Cy", plusOneOf: "b", rsvpStatus: "pending" },
    },
  });
  expect(planAction("chase-list", doc, { heard: new Set(["a"]) })!.steps.map((s) => s.name)).toEqual(["Cy"]);
});

describe("with the new seating on, the engine plans away from the page", () => {
  const { doc } = wedding({ seating: { tables: TABLES }, guests: { ...GUESTS, d: { id: "d", firstName: "Dee", groupId: "work", rsvpStatus: "confirmed" } } });

  it("offers a seating plan without running the engine", () => {
    // One table holds them all, so the engine would find nothing to move; only an offer made without it can be there.
    const { doc: one } = wedding({ seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 8 } } }, guests: { a: { ...GUESTS.a, assignedTableId: "t1" }, b: { ...GUESTS.b, assignedTableId: "t1" } } });
    expect(planAction("reseat-all", one)).toBeNull();
    expect(offers(one, false).map((o) => o.id)).not.toContain("reseat-all");
    expect(offers(one, true).map((o) => o.id)).toContain("reseat-all");
  });

  it("has no plan until the engine answers, then the same plan as before", () => {
    expect(planAction("seat-unseated", doc, { engine: () => null })).toBeNull();
    const later = planAction("seat-unseated", doc, { engine: solve });
    expect(later?.steps).toEqual(planAction("seat-unseated", doc)?.steps);
  });

  it("does not add to a kept plan each time it is read", () => {
    // A pin that cannot be honoured is the thing added to a plan after it is made.
    const { doc: held } = wedding({
      seating: { tables: TABLES, constraints: [{ id: "x", kind: "apart", guestIds: ["c", "d"] }] },
      guests: { ...GUESTS, d: { id: "d", firstName: "Dee", rsvpStatus: "confirmed" } },
      seatingBrief: { pins: { d: "t2" } },
    });
    let kept: ReturnType<typeof solve> | undefined;
    const engine = (input: Parameters<typeof solve>[0]) => (kept ??= solve(input));
    planAction("seat-unseated", held, { engine });
    const unplaced = kept!.unplaced.length;
    const again = planAction("seat-unseated", held, { engine });
    expect(again?.steps.find((step) => step.key === "d")?.why).toContain("pinned to Table 2");
    expect(kept!.unplaced).toHaveLength(unplaced);
  });

  it("says which of the couple's wishes the plan meets, in words", () => {
    const table = Object.keys(TABLES)[0]!;
    const { doc: told } = wedding({
      seating: { tables: TABLES },
      guests: { d: { id: "d", firstName: "Dee", rsvpStatus: "confirmed" } },
      seatingBrief: { rules: [{ kind: "onTables", guestIds: ["d"], tableIds: [table], weight: 10, by: "wishes" }] },
    });
    const plan = planAction("seat-unseated", told, { engine: (input) => solve(input) });
    expect(plan?.wishes?.list).toEqual([{ index: 0, met: true, words: expect.stringContaining("Dee") }]);
    expect(planAction("seat-unseated", told)?.wishes).toBeUndefined();
  });

  it("re-seats by listing only who moves, and starts again when asked", () => {
    const engine = (input: Parameters<typeof solve>[0]) => solveAnnealed(input);
    const gentle = planAction("reseat-all", doc, { engine })!;
    expect(gentle.note).toBeDefined();
    expect(gentle.steps.every((step) => step.guestId !== undefined)).toBe(true);
    expect(planAction("reseat-all", doc, { engine, fresh: true })?.note).toBeUndefined();
  });
});

describe("a next-to wish, with the new seating on", () => {
  const chairs = () => Array.from({ length: 6 }, (_, i) => ({ x: 100 * Math.cos((i * Math.PI) / 3), y: 100 * Math.sin((i * Math.PI) / 3) }));
  const engine = (input: Parameters<typeof solve>[0]) => solveAnnealed(input);

  it("gives the table numbered seats with the two side by side, even when nobody changes table", () => {
    const guests = Object.fromEntries(["a", "b", "c", "d"].map((id) => [id, { id, firstName: id, assignedTableId: "t1", rsvpStatus: "confirmed" }]));
    const { raw, doc } = wedding({
      seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 6, assignedGuestIds: ["a", "b", "c", "d"] } } },
      guests,
      seatingBrief: { laterRules: [{ kind: "nextTo", guestIds: ["a", "c"], weight: 10, by: "wishes" }] },
    });
    const plan = planAction("reseat-all", doc, { engine, chairs })!;
    expect(plan.title).toBe("Seat them side by side");
    expect(plan.reorders).toBe(true);
    expect(plan.note).toContain("Table 1 will have numbered seats");
    expect(plan.wishes?.list).toEqual([{ index: 0, met: true, words: expect.any(String) }]);
    const written = Object.fromEntries((plan as Extract<typeof plan, { kind: "write" }>).slices(raw)) as unknown as { seating: { tables: { t1: { seatMode: string; assignedGuestIds: Array<string | null> } } } };
    const { seatMode, assignedGuestIds } = written.seating.tables.t1;
    expect(seatMode).toBe("seat");
    expect([1, 5]).toContain(Math.abs(assignedGuestIds.indexOf("a") - assignedGuestIds.indexOf("c")));
    expect(assignedGuestIds.filter(Boolean).sort()).toEqual(["a", "b", "c", "d"]);
  });
});

describe("numbered tables, with the new seating on", () => {
  const engine = (input: Parameters<typeof solve>[0]) => solveAnnealed(input);
  const line = () => Array.from({ length: 6 }, (_, i) => ({ x: i * 30, y: 0 }));
  const seated = (table: string, seat: number) => ({ assignedTableId: table, assignedSeatId: `seat_${table}_${seat}`, rsvpStatus: "confirmed" });
  const room = (brief: Record<string, unknown>, extra: Record<string, object> = {}) =>
    wedding({
      seating: {
        tables: {
          t1: { id: "t1", label: "Table 1", capacity: 6, assignedGuestIds: ["a", "b", "c", "d"] },
          t2: { id: "t2", label: "Table 2", capacity: 6, seatMode: "seat", assignedGuestIds: [null, "z", null, "y", null, null] },
        },
      },
      guests: {
        ...Object.fromEntries(["a", "b", "c", "d"].map((id) => [id, { id, firstName: id, assignedTableId: "t1", rsvpStatus: "confirmed" }])),
        z: { id: "z", firstName: "z", ...seated("t2", 1) },
        y: { id: "y", firstName: "y", ...seated("t2", 3) },
        ...extra,
      },
      seatingBrief: brief,
    });
  type Written = { seating: { tables: Record<string, { assignedGuestIds: Array<string | null> }> }; guests: Record<string, { assignedSeatId: string | null }> };
  const written = (plan: ReturnType<typeof planAction>, raw: Record<string, unknown>) => Object.fromEntries((plan as Extract<NonNullable<typeof plan>, { kind: "write" }>).slices(raw)) as unknown as Written;
  const wish = { laterRules: [{ kind: "nextTo", guestIds: ["a", "c"], weight: 10, by: "wishes" }] };

  it("leaves the chairs of a table it changes nothing at as they were", () => {
    const { raw, doc } = room(wish);
    const plan = planAction("reseat-all", doc, { engine, chairs: line })!;
    const out = written(plan, raw);
    expect(out.seating.tables.t2!.assignedGuestIds).toEqual([null, "z", null, "y", null, null]);
    expect([out.guests["z"]!.assignedSeatId, out.guests["y"]!.assignedSeatId]).toEqual(["seat_t2_1", "seat_t2_3"]);
    for (const [i, id] of out.seating.tables.t1!.assignedGuestIds.entries()) if (id) expect(out.guests[id]!.assignedSeatId).toBe(`seat_t1_${i}`);
  });
});
