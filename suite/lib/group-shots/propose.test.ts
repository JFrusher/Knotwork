import { describe, expect, it } from "vitest";
import type { Family, Guest, NamedGroup, Seating } from "@/lib/model/types";
import { propose } from "./propose";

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

const NAMES = { partners: ["Alex", "Sam"] as [string, string] };

describe("propose: template", () => {
  it("produces the five classic sections, every shot built from role members only", () => {
    const sections = propose([], {}, seating(), "template", NAMES);
    expect(sections.map((s) => s.name)).toEqual([
      "The couple",
      "Alex’s family",
      "Sam’s family",
      "Both families",
      "Wedding party",
    ]);
    for (const section of sections) {
      for (const shot of section.shots) {
        expect(shot.members.every((m) => m.kind === "role")).toBe(true);
      }
    }
    expect(sections.flatMap((s) => s.shots).length).toBeGreaterThan(5);
  });

  it("names each shot after the partners, with nobody's pronoun assumed", () => {
    const labels = propose([], {}, seating(), "template", NAMES).flatMap((s) => s.shots.map((shot) => shot.label));
    expect(labels).toContain("Alex with their parents");
    expect(labels).toContain("Sam with their wedding party");
    expect(labels.join(" ")).not.toMatch(/\b(bride|groom|her|his)\b/i);
  });

  it("is idempotent: proposing twice adds nothing the second time", () => {
    const first = propose([], {}, seating(), "template", NAMES);
    const second = propose(first, {}, seating(), "template", NAMES);
    expect(second).toEqual(first);
  });
});

describe("propose: generate", () => {
  it("adds one shot per family, sided by majority Guest.side", () => {
    const guests: Record<string, Guest> = {
      g1: guest("g1", { side: "a" }),
      g2: guest("g2", { side: "a" }),
    };
    const families: Record<string, Family> = { fam1: { id: "fam1", name: "The Hartleys", memberIds: ["g1", "g2"] } };
    const sections = propose([], guests, seating({ families }), "generate", NAMES);
    const alexsFamily = sections.find((s) => s.name === "Alex’s family")!;
    expect(alexsFamily.shots.some((s) => s.label === "The Hartleys")).toBe(true);
  });

  it("adds one shot per named group, groups and subgroups both", () => {
    const guests: Record<string, Guest> = { g1: guest("g1", { subgroupId: "grp1", side: "b" }) };
    const subgroups: Record<string, NamedGroup> = { grp1: { id: "grp1", name: "University friends" } };
    const sections = propose([], guests, seating({ subgroups }), "generate", NAMES);
    const samsFamily = sections.find((s) => s.name === "Sam’s family")!;
    expect(samsFamily.shots.some((s) => s.label === "University friends")).toBe(true);
  });

  it("files an unsided family under Both families", () => {
    const families: Record<string, Family> = { fam1: { id: "fam1", name: "Neighbours", memberIds: [] } };
    const sections = propose([], {}, seating({ families }), "generate", NAMES);
    const both = sections.find((s) => s.name === "Both families")!;
    expect(both.shots.some((s) => s.label === "Neighbours")).toBe(true);
  });

  it("is idempotent: generating twice adds each family once", () => {
    const guests: Record<string, Guest> = { g1: guest("g1", { side: "a" }) };
    const families: Record<string, Family> = { fam1: { id: "fam1", name: "The Hartleys", memberIds: ["g1"] } };
    const first = propose([], guests, seating({ families }), "generate", NAMES);
    const second = propose(first, guests, seating({ families }), "generate", NAMES);
    expect(second).toEqual(first);
  });
});

describe("propose: families with one name", () => {
  const guests = { g1: guest("g1", { familyId: "f1" }), g2: guest("g2", { familyId: "f2" }) };
  const rooms = seating({
    families: { f1: { id: "f1", name: "Smith", memberIds: ["g1"] }, f2: { id: "f2", name: "Smith", memberIds: ["g2"] } },
  });
  const familyShots = (sections: ReturnType<typeof propose>) => sections.flatMap((s) => s.shots).filter((s) => s.members[0]?.kind === "family");

  it("gives each its own shot, told apart by who is in it, and only once", () => {
    const once = propose([], guests, rooms, "generate", NAMES);
    expect(familyShots(once).map((s) => s.label)).toEqual(["Smith (g1)", "Smith (g2)"]);
    expect(familyShots(propose(once, guests, rooms, "generate", NAMES))).toHaveLength(2);
  });

  it("does not offer a family again once the couple has added to its shot", () => {
    const once = propose([], guests, rooms, "generate", NAMES);
    const edited = once.map((section) => ({
      ...section,
      shots: section.shots.map((s) => (s.members[0]?.kind === "family" ? { ...s, members: [...s.members, { kind: "role" as const, ref: "a" as const }] } : s)),
    }));
    expect(familyShots(propose(edited, guests, rooms, "generate", NAMES))).toHaveLength(2);
  });
});
