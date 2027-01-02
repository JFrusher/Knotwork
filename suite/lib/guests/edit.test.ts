// @vitest-environment node
import { describe, expect, it } from "vitest";
import { addOneGuest, changeGuests, dropGuests, editPlace, type GuestSlices, joinPlaces, makePlace, movePlace, pairGuests, placeGuests, removePlace, seatGuests } from "./edit";

const slices = (): GuestSlices => ({
  guests: {
    g1: { id: "g1", firstName: "Ada", lastName: "Byron", assignedTableId: "t1", tags: [], seatingOnly: "kept" },
    g2: { id: "g2", firstName: "Alan", lastName: "Turing", assignedTableId: null, tags: ["uni"] },
    g3: { id: "g3", firstName: "Grace", lastName: "Hopper", assignedTableId: "t2", assignedSeatId: "t2:1" },
  },
  seating: {
    tables: {
      t1: { id: "t1", label: "Table 1", capacity: 8, seatMode: "table", assignedGuestIds: ["g1"] },
      t2: { id: "t2", label: "Table 2", capacity: 4, seatMode: "seat", assignedGuestIds: [null, "g3", null, null] },
    },
    groups: { gr: { id: "gr", name: "Friends", memberIds: ["g2"] } },
    room: { width: 20 },
  },
});

describe("changing guests from the list", () => {
  it("sets a reply on several at once, and keeps every field it did not change", () => {
    const next = changeGuests(slices(), ["g1", "g2"], { rsvpStatus: "declined" });
    expect(next.guests["g1"]).toMatchObject({ rsvpStatus: "declined", seatingOnly: "kept" });
    expect(next.guests["g2"]).toMatchObject({ rsvpStatus: "declined" });
    expect(next.guests["g3"]).toEqual(slices().guests["g3"]);
  });

  it("empties the chair of someone who says no, and of nobody else", () => {
    const tables = (s: GuestSlices) => s.seating["tables"] as Record<string, { assignedGuestIds: unknown[] }>;
    const next = changeGuests(slices(), ["g1", "g3"], { rsvpStatus: "declined" });
    expect(next.guests["g1"]).toMatchObject({ assignedTableId: null });
    expect(next.guests["g3"]).toMatchObject({ assignedTableId: null, assignedSeatId: null });
    expect(tables(next)["t1"]!.assignedGuestIds).toEqual([]);
    expect(tables(next)["t2"]!.assignedGuestIds).toEqual([null, null, null, null]);

    const before = slices();
    const yes = changeGuests(before, ["g1"], { rsvpStatus: "confirmed" });
    expect(yes.guests["g1"]).toMatchObject({ assignedTableId: "t1" });
    expect(yes.seating).toBe(before.seating);
  });

  it("reads a requirement from the guest's own words, as Seating does", () => {
    const next = changeGuests(slices(), ["g2"], { dietaryRaw: "Coeliac" });
    expect(next.guests["g2"]).toMatchObject({ dietaryRaw: "Coeliac", dietary: "gluten-free" });
  });

  it("adds a tag once, and takes one away", () => {
    let next = changeGuests(slices(), ["g1", "g2"], { addTag: "uni" });
    expect(next.guests["g1"]).toMatchObject({ tags: ["uni"] });
    expect(next.guests["g2"]).toMatchObject({ tags: ["uni"] });
    next = changeGuests(next, ["g2"], { removeTag: "uni" });
    expect(next.guests["g2"]).toMatchObject({ tags: [] });
  });
});

describe("seating guests from the list", () => {
  it("moves the guest and both tables' lists together", () => {
    const next = seatGuests(slices(), ["g1", "g2"], "t1");
    expect(next.guests["g2"]).toMatchObject({ assignedTableId: "t1" });
    const tables = next.seating["tables"] as Record<string, { assignedGuestIds: unknown[] }>;
    expect(tables["t1"]!.assignedGuestIds).toEqual(["g1", "g2"]);
  });

  it("frees a seat-level table's chair without closing the gap", () => {
    const next = seatGuests(slices(), ["g3"], "t1");
    const tables = next.seating["tables"] as Record<string, { assignedGuestIds: unknown[] }>;
    expect(tables["t2"]!.assignedGuestIds).toEqual([null, null, null, null]);
    expect(tables["t1"]!.assignedGuestIds).toEqual(["g1", "g3"]);
    expect(next.guests["g3"]).toMatchObject({ assignedTableId: "t1", assignedSeatId: null });
  });

  it("takes a guest off their table", () => {
    const next = seatGuests(slices(), ["g1"], null);
    expect(next.guests["g1"]).toMatchObject({ assignedTableId: null });
    const tables = next.seating["tables"] as Record<string, { assignedGuestIds: unknown[] }>;
    expect(tables["t1"]!.assignedGuestIds).toEqual([]);
    // The rest of the room is untouched.
    expect(next.seating["room"]).toEqual({ width: 20 });
  });
});

describe("removing guests from the list", () => {
  it("takes them out of their table and their group as well", () => {
    const next = dropGuests(slices(), ["g1", "g2"]);
    expect(Object.keys(next.guests)).toEqual(["g3"]);
    const seating = next.seating as { tables: Record<string, { assignedGuestIds: unknown[] }>; groups: Record<string, { memberIds: string[] }> };
    expect(seating.tables["t1"]!.assignedGuestIds).toEqual([]);
    expect(seating.groups["gr"]!.memberIds).toEqual([]);
  });
});

describe("removing guests: everything that points at them", () => {
  const seating = {
    tables: {
      t1: { id: "t1", seatMode: "seat", assignedGuestIds: ["a", "b", null], perSideSeats: { top: 2 } },
      t2: { id: "t2", seatMode: "table", assignedGuestIds: ["c", "a"] },
    },
    groups: { g: { id: "g", name: "College", memberIds: ["a", "c"] } },
    families: { f: { id: "f", name: "Smiths", memberIds: ["a", "b"] } },
    constraints: [
      { id: "r1", kind: "apart", guestIds: ["a", "c"] },
      { id: "r2", kind: "together", guestIds: ["b", "c"] },
    ],
    somethingOnlySeatingKnows: { kept: true },
  };
  const guests = {
    a: { id: "a", firstName: "Ann" },
    b: { id: "b", firstName: "Bo" },
    c: { id: "c", firstName: "Cy", plusOneOf: "a" },
  };

  it("leaves every table, group, family and rule they were in", () => {
    const out = dropGuests({ guests, seating }, ["a"]);
    expect(Object.keys(out.guests)).toEqual(["b", "c"]);
    const tables = out.seating["tables"] as Record<string, { assignedGuestIds: unknown[] }>;
    // Seat mode keeps the hole; table mode closes up.
    expect(tables["t1"]!.assignedGuestIds).toEqual([null, "b", null]);
    expect(tables["t2"]!.assignedGuestIds).toEqual(["c"]);
    expect((out.seating["groups"] as Record<string, { memberIds: string[] }>)["g"]!.memberIds).toEqual(["c"]);
    expect((out.seating["families"] as Record<string, { memberIds: string[] }>)["f"]!.memberIds).toEqual(["b"]);
    expect((out.seating["constraints"] as Array<{ id: string }>).map((r) => r.id)).toEqual(["r2"]);
  });

  it("keeps someone who was their plus-one, with the link cleared", () => {
    const out = dropGuests({ guests, seating }, ["a"]);
    expect(out.guests["c"]).toEqual({ id: "c", firstName: "Cy", plusOneOf: null });
  });

  it("copies everything else in the seating as it was", () => {
    const out = dropGuests({ guests, seating }, ["a"]);
    expect(out.seating["somethingOnlySeatingKnows"]).toEqual({ kept: true });
    expect((out.seating["tables"] as Record<string, Record<string, unknown>>)["t1"]!["perSideSeats"]).toEqual({ top: 2 });
  });
});

describe("pairing guests", () => {
  it("adds an apart pair to seating.constraints, leaving everything else as it was", () => {
    const next = pairGuests(slices(), "apart", "g1", "g2");
    expect(next.seating["constraints"]).toMatchObject([{ kind: "apart", guestIds: ["g1", "g2"] }]);
    expect(next.guests).toEqual(slices().guests);
  });

  it("refuses a second rule for the same pair, in either order", () => {
    const once = pairGuests(slices(), "apart", "g1", "g2");
    expect(() => pairGuests(once, "together", "g2", "g1")).toThrow(/already a rule/);
    expect(() => pairGuests(slices(), "apart", "g1", "g1")).toThrow(/two different/);
  });
});

describe("adding a guest by hand", () => {
  it("puts them on the list and at the table, touching nobody else", () => {
    const next = addOneGuest(slices(), { firstName: "Joan", lastName: "Clarke", rsvpStatus: "pending" }, "t1");
    const joan = Object.values(next.guests).find((guest) => (guest as { firstName: string }).firstName === "Joan");
    expect(joan).toMatchObject({ lastName: "Clarke", rsvpStatus: "pending", assignedTableId: "t1" });
    expect(next.guests["g1"]).toEqual(slices().guests["g1"]);
    const tables = next.seating["tables"] as Record<string, { assignedGuestIds: unknown[] }>;
    expect(tables["t1"]!.assignedGuestIds).toHaveLength(2);
  });

  it("gives no chair to someone who is not coming", () => {
    const next = addOneGuest(slices(), { firstName: "Joan", rsvpStatus: "declined" }, "t1");
    expect(next.seating).toEqual(slices().seating);
  });

  it("leaves them without a table when none is given", () => {
    const next = addOneGuest(slices(), { firstName: "Joan" }, null);
    expect(Object.keys(next.guests)).toHaveLength(4);
    expect(next.seating).toEqual(slices().seating);
  });
});

describe("groups, subgroups and families from the list", () => {
  const at = (s: GuestSlices, id: string) => s.guests[id] as Record<string, unknown>;
  const members = (s: GuestSlices, key: string, id: string) => (s.seating[key] as Record<string, { memberIds: string[] }>)[id]!.memberIds;

  it("joins a subgroup and a household separately, and leaves both with ''", () => {
    const sub = makePlace(slices(), { kind: "subgroup", name: " Flatmates ", inside: "gr" });
    const fam = makePlace(sub.slices, { kind: "family", name: "Byron", inside: sub.id });
    const next = placeGuests(placeGuests(fam.slices, ["g1", "g3"], sub.id), ["g1", "g3"], fam.id);
    expect(at(next, "g1")).toMatchObject({ groupId: "gr", subgroupId: sub.id, familyId: fam.id, assignedTableId: "t1", seatingOnly: "kept" });
    expect((next.seating["subgroups"] as Record<string, unknown>)[sub.id]).toMatchObject({ name: "Flatmates", parentGroupId: "gr" });
    for (const [key, id] of [["subgroups", sub.id], ["families", fam.id]] as const) expect(members(next, key, id)).toEqual(["g1", "g3"]);
    expect(next.seating["room"]).toEqual({ width: 20 });

    const out = placeGuests(next, ["g1"], "");
    expect(at(out, "g1")).toMatchObject({ groupId: null, subgroupId: null, familyId: null });
    expect(members(out, "families", fam.id)).toEqual(["g3"]);
    expect(members(out, "groups", "gr")).not.toContain("g1");
  });

  it("takes only the guest named out of a group, and the plus-one out of the household", () => {
    const fam = makePlace(slices(), { kind: "family", name: "Byron", inside: "gr" });
    const both = { ...fam.slices, guests: { ...fam.slices.guests, g2: { ...at(fam.slices, "g2"), plusOneOf: "g1" } } };
    const start = placeGuests(placeGuests(both, ["g1", "g2"], "gr"), ["g1", "g2"], fam.id);
    const out = placeGuests(start, ["g1"], "");
    expect(at(out, "g1")).toMatchObject({ groupId: null, familyId: null });
    // The plus-one leaves the household with their host, but not the group.
    expect(at(out, "g2")).toMatchObject({ groupId: "gr", familyId: null });
  });

  it("adds a guest straight into a family on its own", () => {
    const fam = makePlace(slices(), { kind: "family", name: "Clarke", inside: "" });
    const next = addOneGuest(fam.slices, { firstName: "Joan" }, "t1", [fam.id]);
    const id = members(next, "families", fam.id)[0]!;
    expect(at(next, id)).toMatchObject({ firstName: "Joan", familyId: fam.id, groupId: null, assignedTableId: "t1" });
  });

  it("refuses a place that is gone, or one with no name", () => {
    expect(() => placeGuests(slices(), ["g1"], "gone")).toThrow("is gone");
    expect(() => makePlace(slices(), { kind: "subgroup", name: "Flatmates", inside: "gone" })).toThrow("is gone");
    expect(() => makePlace(slices(), { kind: "family", name: " ", inside: "" })).toThrow("name");
  });
});

describe("changing a whole group, subgroup or family", () => {
  type Held = { name: string; colour: string; memberIds: string[]; parentGroupId?: string | null; parentSubgroupId?: string | null };
  const held = (s: GuestSlices, key: "groups" | "subgroups" | "families") => (s.seating[key] ?? {}) as Record<string, Held>;
  const at = (s: GuestSlices, id: string) => {
    const { groupId, subgroupId, familyId } = s.guests[id] as Record<string, unknown>;
    return { groupId, subgroupId, familyId: familyId ?? null };
  };
  /** Work › Analysts › Byron holds g1, and g2 is an analyst in no family. */
  const start = () => {
    // The shared room lists g2 in a group g2 does not claim; here both sides start out agreeing.
    const room = { ...slices(), seating: { ...slices().seating, groups: { gr: { id: "gr", name: "Friends", memberIds: [] } } } };
    const work = makePlace(room, { kind: "group", name: "Work", inside: "" });
    const sub = makePlace(work.slices, { kind: "subgroup", name: "Analysts", inside: work.id });
    const fam = makePlace(sub.slices, { kind: "family", name: "Byron", inside: sub.id });
    const all = placeGuests(placeGuests(placeGuests(fam.slices, ["g1"], sub.id), ["g1"], fam.id), ["g2"], sub.id);
    return { all, work: work.id, sub: sub.id, fam: fam.id };
  };
  /** Both sides of every membership say the same thing. */
  const agree = (s: GuestSlices) => {
    for (const [key, field] of [["groups", "groupId"], ["subgroups", "subgroupId"], ["families", "familyId"]] as const) {
      const saidByGuests = Object.entries(s.guests).flatMap(([id, g]) => ((g as Record<string, unknown>)[field] ? [`${(g as Record<string, string>)[field]}:${id}`] : []));
      const saidByPlaces = Object.entries(held(s, key)).flatMap(([id, it]) => it.memberIds.map((m) => `${id}:${m}`));
      expect(saidByGuests.sort()).toEqual(saidByPlaces.sort());
    }
  };

  it("moves a family with everyone in it, into a group and out on its own", () => {
    const { all, sub, fam } = start();
    const next = movePlace(all, fam, "gr");
    expect(at(next, "g1")).toEqual({ groupId: "gr", subgroupId: null, familyId: fam });
    expect(at(next, "g2")).toEqual(at(all, "g2"));
    expect(held(next, "subgroups")[sub]!.memberIds).toEqual(["g2"]);
    agree(next);
    const alone = movePlace(next, fam, "");
    expect(at(alone, "g1")).toEqual({ groupId: null, subgroupId: null, familyId: fam });
    agree(alone);
    expect(next.seating["room"]).toEqual({ width: 20 });
  });

  it("moves a subgroup, leaving households alone, and only into a group", () => {
    const { all, sub, fam } = start();
    const next = movePlace(all, sub, "gr");
    expect(at(next, "g1")).toEqual({ groupId: "gr", subgroupId: sub, familyId: fam });
    expect(at(next, "g2")).toEqual({ groupId: "gr", subgroupId: sub, familyId: null });
    agree(next);
    expect(() => movePlace(all, sub, "")).toThrow("cannot go there");
    expect(() => movePlace(all, sub, fam)).toThrow("cannot go there");
  });

  it("renames, recolours and moves in one go, and refuses no name", () => {
    const { all, fam } = start();
    const next = editPlace(all, fam, { name: " Lovelace ", colour: "#123456", inside: "" });
    expect(held(next, "families")[fam]).toMatchObject({ name: "Lovelace", colour: "#123456", memberIds: ["g1"] });
    expect(at(next, "g1")).toEqual(at(all, "g1"));
    agree(next);
    expect(() => editPlace(all, fam, { name: " ", colour: "", inside: "" })).toThrow("name");
    expect(() => editPlace(all, "gone", { name: "X", colour: "", inside: "" })).toThrow("is gone");
  });

  it("removes a group or subgroup and keeps households, and everyone on the list", () => {
    const { all, sub, fam, work } = start();
    const noSub = removePlace(all, sub);
    expect(at(noSub, "g1")).toEqual({ groupId: work, subgroupId: null, familyId: fam });
    expect(at(noSub, "g2")).toEqual({ groupId: work, subgroupId: null, familyId: null });
    agree(noSub);
    const noGroup = removePlace(all, work);
    expect(at(noGroup, "g1")).toEqual({ groupId: null, subgroupId: null, familyId: fam });
    expect(at(noGroup, "g2")).toEqual({ groupId: null, subgroupId: null, familyId: null });
    expect(Object.keys(held(noGroup, "subgroups"))).toEqual([]);
    agree(noGroup);
    const noFamily = removePlace(all, fam);
    expect(at(noFamily, "g1")).toEqual({ groupId: work, subgroupId: sub, familyId: null });
    agree(noFamily);
  });

  it("joins two of a kind, and only of a kind", () => {
    const { all, sub, fam, work } = start();
    const other = makePlace(all, { kind: "subgroup", name: "Old analysts", inside: "gr" });
    const subs = joinPlaces(other.slices, sub, other.id);
    expect(at(subs, "g1")).toEqual({ groupId: "gr", subgroupId: other.id, familyId: fam });
    expect(at(subs, "g2")).toEqual({ groupId: "gr", subgroupId: other.id, familyId: null });
    expect(held(subs, "subgroups")[sub]).toBeUndefined();
    agree(subs);
    const byrons = makePlace(all, { kind: "family", name: "The Byrons", inside: "" });
    const fams = joinPlaces(byrons.slices, fam, byrons.id);
    expect(at(fams, "g1")).toEqual({ groupId: work, subgroupId: sub, familyId: byrons.id });
    agree(fams);
    expect(at(joinPlaces(all, work, "gr"), "g1")).toEqual({ groupId: "gr", subgroupId: sub, familyId: fam });
    expect(() => joinPlaces(all, fam, "gr")).toThrow("two of a kind");
  });

  it("goes by what the guests say where a family's own list has gone stale", () => {
    const { all, fam } = start();
    const other = makePlace(all, { kind: "family", name: "Turing", inside: "" });
    const apart = placeGuests(other.slices, ["g2"], other.id);
    // The Byrons' list wrongly claims g2, and has missed g1.
    const families = held(apart, "families");
    const stale = { ...apart, seating: { ...apart.seating, families: { ...families, [fam]: { ...families[fam]!, memberIds: ["g2"] } } } };
    for (const next of [movePlace(stale, fam, "gr"), removePlace(stale, fam), joinPlaces(makePlace(stale, { kind: "family", name: "X", inside: "" }).slices, fam, other.id)]) {
      expect(at(next, "g2").familyId).toBe(other.id);
      agree(next);
    }
    expect(at(movePlace(stale, fam, "gr"), "g1")).toEqual({ groupId: "gr", subgroupId: null, familyId: fam });
  });
});

it("keeps the child tick on a guest being added", () => {
  const next = addOneGuest(slices(), { firstName: "Joan", child: true }, null);
  expect((Object.values(next.guests) as Array<{ firstName: string }>).find((guest) => guest.firstName === "Joan")).toMatchObject({ child: true });
});

describe("seating someone at a table with numbered chairs", () => {
  it("gives them a free chair and moves nobody else", () => {
    const guest = (id: string, table: string | null, seat: number | null) => ({ id, firstName: id, assignedTableId: table, assignedSeatId: seat === null ? null : `seat_t1_${seat}` });
    const next = seatGuests(
      {
        guests: { a: guest("a", "t1", 1), b: guest("b", "t1", 3), c: guest("c", null, null) },
        seating: { tables: { t1: { id: "t1", label: "1", capacity: 4, seatMode: "seat", assignedGuestIds: [null, "a", null, "b"] } } },
      },
      ["c"],
      "t1",
    );
    expect((next.seating as { tables: { t1: { assignedGuestIds: unknown } } }).tables.t1.assignedGuestIds).toEqual(["c", "a", null, "b"]);
    expect(Object.values(next.guests as Record<string, { assignedSeatId: string | null }>).map((g) => g.assignedSeatId)).toEqual(["seat_t1_1", "seat_t1_3", "seat_t1_0"]);
  });

  it("leaves everyone seated when one already there is seated there again, even over capacity", () => {
    const ids = ["a", "b", "c", "d"];
    const guests = Object.fromEntries(ids.map((id) => [id, { id, firstName: id, assignedTableId: "t1", assignedSeatId: null }]));
    const seating = { tables: { t1: { id: "t1", label: "1", capacity: 2, seatMode: "seat", assignedGuestIds: ids } } };
    expect(seatGuests({ guests, seating }, ["c"], "t1")).toEqual({ guests, seating });
  });
});
