import { describe, expect, it } from "vitest";
import type { Cast, CustomRole, Guest, Seating, Shot } from "@/lib/model/types";
import { emptyCast } from "@/lib/model/slices";
import { resolveMembers } from "./resolve";

const guest = (id: string, extra: Partial<Guest> = {}): Guest => ({
  id,
  firstName: id,
  lastName: "",
  knownAs: "",
  email: "",
  rsvpStatus: "confirmed",
  dietary: "",
  dietaryRaw: "",
  entree: "",
  notes: "",
  side: "",
  groupId: null,
  subgroupId: null,
  familyId: null,
  assignedTableId: null,
  tags: [],
  plusOneOf: null,
  gift: "",
  thankedOn: "",
  ...extra,
});

const seating = (extra: Partial<Seating> = {}): Seating => ({
  tables: {},
  groups: {},
  subgroups: {},
  families: {},
  zones: {},
  obstacles: {},
  constraints: [],
  snapshots: [],
  room: { widthUnits: 0, heightUnits: 0, width: 0, height: 0, backgroundColour: "", spaces: [] },
  settings: {
    defaultSeatMode: "table",
    pixelsPerUnit: 1,
    gridSnap: true,
    gridSize: 1,
    snapAlign: true,
    showChairs: true,
    chairSizeUnits: 1,
    showDietaryBadges: true,
    showGroupColours: true,
    unitSystem: "metric",
    guestRoomAnimate: true,
    guestRoomMarkSeat: true,
    customTablePresets: [],
  },
  ...extra,
});

const shot = (members: Shot["members"], extra: Partial<Shot> = {}): Shot => ({
  id: "sh1",
  label: "",
  members,
  notes: "",
  ...extra,
});

const NAMES = { partners: ["Alex", "Sam"] as [string, string] };

describe("resolveMembers: member kinds", () => {
  it("resolves a guest member by id", () => {
    const guests = { g1: guest("g1", { firstName: "Charis" }) };
    const result = resolveMembers(shot([{ kind: "guest", ref: "g1" }]), guests, seating(), emptyCast(), [], NAMES);
    expect(result.people).toEqual([{ guestId: "g1", name: "Charis", rsvpStatus: "confirmed" }]);
    expect(result.problems).toEqual([]);
  });

  it("resolves a family member to all its members", () => {
    const guests = { g1: guest("g1", { firstName: "A" }), g2: guest("g2", { firstName: "B" }) };
    const s = seating({ families: { fam1: { id: "fam1", name: "Hartley", memberIds: ["g1", "g2"] } } });
    const result = resolveMembers(shot([{ kind: "family", ref: "fam1" }]), guests, s, emptyCast(), [], NAMES);
    expect(result.people.map((p) => p.name)).toEqual(["A", "B"]);
  });

  it("resolves a group member to every guest tagged with it, group or subgroup", () => {
    const guests = {
      g1: guest("g1", { firstName: "A", groupId: "grp1" }),
      g2: guest("g2", { firstName: "B", subgroupId: "grp1" }),
      g3: guest("g3", { firstName: "C" }),
    };
    const s = seating({ subgroups: { grp1: { id: "grp1", name: "University" } } });
    const result = resolveMembers(shot([{ kind: "group", ref: "grp1" }]), guests, s, emptyCast(), [], NAMES);
    expect(result.people.map((p) => p.name).sort()).toEqual(["A", "B"]);
  });

  it("resolves a role member through the cast", () => {
    const guests = { g1: guest("g1", { firstName: "Charis" }) };
    const cast: Cast = { ...emptyCast(), a: ["g1"] };
    const result = resolveMembers(shot([{ kind: "role", ref: "a" }]), guests, seating(), cast, [], NAMES);
    expect(result.people.map((p) => p.name)).toEqual(["Charis"]);
  });

  it("says which partner's person is missing, by name", () => {
    const result = resolveMembers(shot([{ kind: "role", ref: "b-mother" }]), {}, seating(), emptyCast(), [], NAMES);
    expect(result.problems).toContainEqual({ kind: "dangling", detail: "No one is set as Sam’s mother yet" });
  });

  it("resolves a text member with no guest id", () => {
    const result = resolveMembers(shot([{ kind: "text", ref: "the dog" }]), {}, seating(), emptyCast(), [], NAMES);
    expect(result.people).toEqual([{ guestId: null, name: "the dog", rsvpStatus: null }]);
  });

  it("resolves a customRole member to all its members", () => {
    const guests = { g1: guest("g1", { firstName: "A" }), g2: guest("g2", { firstName: "B" }) };
    const customRoles: CustomRole[] = [{ id: "crole1", name: "Ushers", guestIds: ["g1", "g2"] }];
    const result = resolveMembers(
      shot([{ kind: "customRole", ref: "crole1" }]),
      guests,
      seating(),
      emptyCast(),
      customRoles,
      NAMES,
    );
    expect(result.people.map((p) => p.name)).toEqual(["A", "B"]);
  });
});

describe("resolveMembers: dedupe and order", () => {
  it("prints a guest once, at their first position, even named twice", () => {
    const guests = { g1: guest("g1", { firstName: "A" }), g2: guest("g2", { firstName: "B" }) };
    const s = seating({ families: { fam1: { id: "fam1", name: "F", memberIds: ["g1"] } } });
    const result = resolveMembers(
      shot([{ kind: "guest", ref: "g2" }, { kind: "family", ref: "fam1" }, { kind: "guest", ref: "g1" }]),
      guests,
      s,
      emptyCast(),
      [],
      NAMES,
    );
    expect(result.people.map((p) => p.name)).toEqual(["B", "A"]);
  });
});

describe("resolveMembers: problems", () => {
  it("flags a guest member that does not exist", () => {
    const result = resolveMembers(shot([{ kind: "guest", ref: "ghost" }]), {}, seating(), emptyCast(), [], NAMES);
    expect(result.problems).toEqual([{ kind: "dangling", detail: expect.stringContaining("no longer exists") }]);
  });

  it("flags a family member that does not exist", () => {
    const result = resolveMembers(shot([{ kind: "family", ref: "ghost" }]), {}, seating(), emptyCast(), [], NAMES);
    expect(result.problems).toEqual([{ kind: "dangling", detail: expect.stringContaining("family") }]);
  });

  it("flags a role with nobody set", () => {
    const result = resolveMembers(shot([{ kind: "role", ref: "a" }]), {}, seating(), emptyCast(), [], NAMES);
    expect(result.problems).toEqual(
      expect.arrayContaining([{ kind: "dangling", detail: expect.stringContaining("Alex") }]),
    );
  });

  it("flags a declined guest without dropping them from the shot", () => {
    const guests = { g1: guest("g1", { firstName: "Charis", rsvpStatus: "declined" }) };
    const result = resolveMembers(shot([{ kind: "guest", ref: "g1" }]), guests, seating(), emptyCast(), [], NAMES);
    expect(result.people).toHaveLength(1);
    expect(result.problems).toEqual([{ kind: "declined", name: "Charis" }]);
  });

  it("flags an empty shot when nothing resolves to a person", () => {
    const result = resolveMembers(shot([]), {}, seating(), emptyCast(), [], NAMES);
    expect(result.problems).toEqual([{ kind: "empty" }]);
  });

  it("flags a customRole member that does not exist", () => {
    const result = resolveMembers(shot([{ kind: "customRole", ref: "ghost" }]), {}, seating(), emptyCast(), [], NAMES);
    expect(result.problems).toEqual([{ kind: "dangling", detail: expect.stringContaining("no longer exists") }]);
  });

  it("flags a customRole with nobody set", () => {
    const customRoles: CustomRole[] = [{ id: "crole1", name: "Ushers", guestIds: [] }];
    const result = resolveMembers(
      shot([{ kind: "customRole", ref: "crole1" }]),
      {},
      seating(),
      emptyCast(),
      customRoles,
      NAMES,
    );
    expect(result.problems).toEqual(
      expect.arrayContaining([{ kind: "dangling", detail: expect.stringContaining("Ushers") }]),
    );
  });
});

describe("resolveMembers: label", () => {
  it("keeps a typed label as-is", () => {
    const result = resolveMembers(shot([], { label: "Couple, alone" }), {}, seating(), emptyCast(), [], NAMES);
    expect(result.label).toBe("Couple, alone");
  });

  it("builds a blank label from the resolved names", () => {
    const guests = { g1: guest("g1", { firstName: "A" }), g2: guest("g2", { firstName: "B" }) };
    const result = resolveMembers(
      shot([{ kind: "guest", ref: "g1" }, { kind: "guest", ref: "g2" }]),
      guests,
      seating(),
      emptyCast(),
      [],
      NAMES,
    );
    expect(result.label).toBe("A + B");
  });

  it("falls back to a placeholder when a blank label resolves to nobody", () => {
    const result = resolveMembers(shot([]), {}, seating(), emptyCast(), [], NAMES);
    expect(result.label).toBe("Untitled");
  });

  it("builds a blank label from each member's own descriptor, not the people it resolves to", () => {
    const s = seating({ families: { fam1: { id: "fam1", name: "Hartley family", memberIds: [] } } });
    const result = resolveMembers(
      shot([{ kind: "role", ref: "a" }, { kind: "role", ref: "a-party" }, { kind: "family", ref: "fam1" }]),
      {},
      s,
      emptyCast(),
      [],
      NAMES,
    );
    expect(result.label).toBe("Alex + Alex’s wedding party + Hartley family");
  });

  it("names a custom role in the built label", () => {
    const customRoles: CustomRole[] = [{ id: "crole1", name: "Me and my family", guestIds: [] }];
    const result = resolveMembers(
      shot([{ kind: "customRole", ref: "crole1" }]),
      {},
      seating(),
      emptyCast(),
      customRoles,
      NAMES,
    );
    expect(result.label).toBe("Me and my family");
  });
});
