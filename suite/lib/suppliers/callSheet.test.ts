// @vitest-environment node
import { readCrew } from "@/lib/model/slices";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { fingerprint } from "@/lib/documents/fingerprint";
import { calendar, calendarFile } from "@/apps/timeline/render/ics/calendar";
import { readTimeline } from "@/lib/model/slices";
import { callSheet } from "./callSheet";

type Raw = Record<string, any>;
const raw: Raw = JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8"));
const doc = migrate(raw);
const team = (tag: string) => (raw.crew.teams as Array<{ id: string; tag: string }>).find((entry) => entry.tag === tag)!.id;

describe("a supplier's call sheet", () => {
  it("has their arrival, their people and their jobs, and nothing of anyone else's", () => {
    const sheet = callSheet(doc, team("photographer"), null)!;
    expect(sheet).toEqual({
      wedding: { names: "Alex & Sam", date: "2028-06-01", venue: "The Old Granary" },
      supplier: "Eleanor Vane Photography",
      arrival: "07:45",
      people: ["Maya Ivers"],
      jobs: [{ label: "Photograph the ceremony", when: "13:30–14:15", where: "Orangery", during: "Ceremony" }],
      before: [],
      calendar: {
        couple: "Alex & Sam",
        tagLabel: "Eleanor Vane Photography",
        events: [
          { id: "blk-prep", label: "Getting ready", location: "The suite", startMin: 480, endMin: 660 },
          { id: "blk-ceremony", label: "Ceremony", location: "Orangery", startMin: 810, endMin: 855 },
          { id: "blk-confetti", label: "Confetti", location: "Front steps", startMin: 855, endMin: 870 },
          { id: "blk-groups", label: "Group photographs", location: "Lawn", startMin: 945, endMin: 975 },
          { id: "blk-portraits", label: "Couple portraits", location: "Walled garden", startMin: 975, endMin: 1005 },
          { id: "blk-cake", label: "Cake cutting", location: "Great hall", startMin: 1190, endMin: 1200 },
        ],
      },
    });
    // No guest travels on it. Whole names: a surname alone can be a trading
    // name too — "Eleanor Vane Photography" is not the Vane family.
    const text = JSON.stringify(sheet);
    const guests = Object.values(raw.guests as Record<string, { firstName: string; lastName: string }>).map(
      (guest) => `${guest.firstName} ${guest.lastName}`,
    );
    expect(guests.filter((name) => text.includes(name))).toEqual([]);
  });

  it("names their calendar as their card does, not as the Timeline once did", () => {
    const teams = (raw.crew.teams as Raw[]).map((entry) => (entry.tag === "photographer" ? { ...entry, name: "Vane & Daughter" } : entry));
    const sheet = callSheet(migrate({ ...raw, crew: { ...raw.crew, teams } }), team("photographer"), null)!;
    expect(sheet.calendar.tagLabel).toBe("Vane & Daughter");
  });

  it("changes when their jobs do, and not when a guest's details do", () => {
    const seen = (changed: Raw) => fingerprint(callSheet(migrate(changed), team("photographer"), null));
    const theirs = (raw.crew.jobs as Array<{ id: string; teamId: string | null }>).find(
      (job) => job.teamId === team("photographer"),
    )!;
    const relabelled = {
      ...raw,
      crew: {
        ...raw.crew,
        jobs: (raw.crew.jobs as Raw[]).map((job) => (job.id === theirs.id ? { ...job, label: "Photograph the vows" } : job)),
      },
    };
    const guestId = Object.keys(raw.guests)[0]!;
    const guestChanged = { ...raw, guests: { ...raw.guests, [guestId]: { ...raw.guests[guestId], dietary: "No nuts" } } };

    expect(seen(relabelled)).not.toBe(seen(raw));
    expect(seen(guestChanged)).toBe(seen(raw));
  });

  it("makes the same calendar file the Timeline downloads for that supplier", () => {
    const now = new Date("2028-05-01T09:00:00Z");
    const sheet = callSheet(doc, team("registrar"), null)!;
    const fromTimeline = calendar(readTimeline(doc), { date: "2028-06-01", tag: "registrar", now });
    expect(calendarFile(sheet.calendar, sheet.wedding.date, now)).toBe(fromTimeline);
    expect(fromTimeline).toContain("SUMMARY:Ceremony");
    // Block notes can say anything, so they go to nobody's calendar.
    expect(fromTimeline).not.toContain("DESCRIPTION:");
  });

  it("is nothing for a supplier the wedding does not have", () => {
    expect(callSheet(doc, "no-such-team", null)).toBeNull();
  });
});

it("carries the planner's name only when they have given one", () => {
  const brand = { name: "Rowan Lane", contact: "", website: "", colour: "#d4af37", logo: "" };
  expect(callSheet(doc, team("photographer"), brand)?.plannedBy).toEqual(brand);
  expect(callSheet(doc, team("photographer"), null)).not.toHaveProperty("plannedBy");
});

describe("what the couple tick for a supplier", () => {
  const shared = (shares: string[]) =>
    migrate({
      ...raw,
      guests: {
        a: { id: "a", firstName: "Ada", rsvpStatus: "confirmed", entree: "Chicken" },
        b: { id: "b", firstName: "Bo", rsvpStatus: "pending", entree: "", child: true },
        c: { id: "c", firstName: "Cy", rsvpStatus: "declined", entree: "Chicken", child: true },
      },
      crew: { ...raw.crew, teams: raw.crew.teams.map((t: Raw) => ({ ...t, shares })) },
    });

  it("is nothing until ticked", () => {
    const sheet = callSheet(shared([]), team("photographer"), null)!;
    expect(sheet.numbers).toBeUndefined();
    expect(sheet.wholeDay).toBeUndefined();
  });

  it("counts those not declined, without naming anyone", () => {
    const sheet = callSheet(shared(["numbers", "day"]), team("photographer"), null)!;
    expect(sheet.numbers).toEqual({
      coming: 2,
      toReply: 1,
      children: 1,
      courses: [{ course: "Chicken", count: 1 }, { course: "Not chosen yet", count: 1 }],
    });
    expect(sheet.wholeDay!.length).toBeGreaterThan(sheet.calendar.events.length);
    expect(JSON.stringify(sheet)).not.toMatch(/Ada|Bo\b|Cy\b/);
  });
});

describe("diets and the room, where ticked", () => {
  const doc = migrate({
    ...raw,
    guests: {
      a: { id: "a", firstName: "Ada", dietary: "vegan", dietaryRaw: "Vegan, carries an epipen" },
      b: { id: "b", firstName: "Bo", dietary: "something typed by hand" },
    },
    seating: { ...raw.seating, tables: { t: { ...Object.values<Raw>(raw.seating.tables)[0], id: "t", label: "Table 1", assignedGuestIds: ["a"] } } },
    crew: { ...raw.crew, teams: raw.crew.teams.map((t: Raw) => ({ ...t, shares: ["diets", "room"] })) },
  });

  it("counts by table, with no name and nothing a guest said", () => {
    const sheet = callSheet(doc, team("photographer"), null)!;
    expect(sheet.diets).toEqual([
      { table: "Table 1", counts: [{ diet: "Vegan", count: 1 }] },
      { table: "Not seated yet", counts: [{ diet: "Other", count: 1 }] },
    ]);
    expect(sheet.room!.tables.map((table) => table.label)).toEqual(["Table 1"]);
    expect(JSON.stringify(sheet)).not.toMatch(/Ada|epipen|typed by hand|assignedGuestIds/);
  });
});

it("carries the note written for that supplier alone, never the private notes, and no key when empty", () => {
  const noted = migrate({
    ...raw,
    crew: { ...raw.crew, teams: raw.crew.teams.map((t: Raw) => (t.id === team("photographer") ? { ...t, notes: "private", sheetNote: "  Use the side gate " } : { ...t, sheetNote: "   " })) },
  });
  const sheet = callSheet(noted, team("photographer"), null)!;
  expect(sheet.note).toBe("Use the side gate");
  expect(JSON.stringify(sheet)).not.toContain("private");
  const other = readCrew(noted).teams.find((t) => t.id !== team("photographer"))!;
  expect(callSheet(noted, other.id, null)).not.toHaveProperty("note");
  // A hand-edited or imported file can hold anything.
  const odd = migrate({ ...raw, crew: { ...raw.crew, teams: raw.crew.teams.map((t: Raw) => ({ ...t, sheetNote: 1 })) } });
  expect(callSheet(odd, team("photographer"), null)).not.toHaveProperty("note");
});

describe("how tables are laid", () => {
  const laid = { id: "s", name: "Guest tables", place: [{ id: "p", kind: "plate", name: "Plate", x: 0, y: 14, width: 27, height: 27, turn: 0, colour: "", brings: "venue" }], middle: [], tableIds: [Object.keys(raw.seating.tables)[0]!], from: { token: "0".repeat(32), venue: "The Barn", name: "Guest tables", taken: "{}" } };
  const id = team("photographer");
  const sheetWith = (shares: string[], extra: Raw = {}) =>
    callSheet(migrate({ ...raw, crew: { ...raw.crew, teams: (raw.crew.teams as Raw[]).map((t) => (t.id === id ? { ...t, shares } : t)) }, tableSetups: { setups: [laid, { ...laid, id: "idle", tableIds: [] }] }, ...extra }), id, null)!;

  it("travels only when ticked, for setups some table uses, by table label", () => {
    expect(sheetWith([], { tools: { shown: ["seating", "tables"] } })).not.toHaveProperty("setups");
    const table = raw.seating.tables[laid.tableIds[0]!];
    expect(sheetWith(["setups"], { tools: { shown: ["seating", "tables"] } }).setups).toMatchObject([{ setup: { name: "Guest tables", tableIds: [] }, tables: [table.label], needs: [{ name: "Plate", total: table.capacity }] }]);
  });

  it("does not say which venue's page a setup came from", () => {
    const text = JSON.stringify(sheetWith(["setups"], { tools: { shown: ["seating", "tables"] } }));
    expect(text).not.toContain("The Barn");
    expect(text).not.toContain("0".repeat(32));
  });

  it("goes when Tables is taken away again", () => {
    expect(sheetWith(["setups"], { tools: { shown: ["seating"] } })).not.toHaveProperty("setups");
  });
});
