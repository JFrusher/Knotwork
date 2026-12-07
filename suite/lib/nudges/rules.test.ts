import { describe, expect, it } from "vitest";
import { emptyKnotwork, mergeSlice, migrate } from "@jfrusher/knotwork";
import { applyNudge, nudgesFor } from "./rules";
import { readBar, readCrew, readGuests, readSeating, readShots } from "@/lib/model/slices";

type Raw = Record<string, unknown>;
const guest = (id: string, firstName: string, more: Record<string, unknown> = {}) => ({ id, firstName, lastName: "", rsvpStatus: "confirmed", ...more });
const block = (id: string, label: string, anchorMin: number) => ({ id, label, anchorMin, durationMin: 30, lane: "Main day" });

const BASE: Raw = {
  ...emptyKnotwork(),
  guests: { a: guest("a", "Ann", { assignedTableId: "t1", dietary: "vegan" }), b: guest("b", "Bo") },
  seating: { tables: { t1: { id: "t1", label: "Table 1", capacity: 2, assignedGuestIds: ["a"] } } },
  shots: { sections: [{ id: "s", name: "Family", shots: [{ id: "x", label: "", notes: "", members: [{ kind: "guest", ref: "a" }, { kind: "guest", ref: "b" }] }] }] },
  timeline: { lanes: ["Main day"], blocks: [block("c", "Ceremony", 780), block("d", "Drinks", 840)] },
  ceremony: { blockId: "c", officiant: "" },
  crew: {
    people: [{ id: "p1", name: "Sam", teamId: null }],
    teams: [{ id: "tm", name: "Snap Photography", cost: null, deposit: 300 }],
    jobs: [{ id: "j1", label: "Photos", blockId: "d", personIds: ["p1"], teamId: "tm", status: "todo", dueOn: "" }],
  },
};
const change = (raw: Raw, slice: string, value: unknown) => mergeSlice(raw, slice as never, value);
const run = (after: Raw) => nudgesFor(migrate(BASE), migrate(after));
const applied = (after: Raw, keyStart: string, yes = true) => {
  const nudge = run(after).find((n) => n.key.startsWith(keyStart))!;
  const entries = applyNudge(after, nudge, { tasks: nudge.tasks, yes: yes ? nudge.questions : [] });
  return { nudge, doc: migrate(entries.reduce((raw, [slice, value]) => mergeSlice(raw, slice, value), after)) };
};

describe("nudges", () => {
  it("says nothing when nothing changed", () => {
    expect(run(BASE)).toEqual([]);
  });

  it("asks to free the seat and the photos of a guest who can't come, and tells the caterer, in one go", () => {
    const after = change(BASE, "guests", { ...(BASE.guests as Raw), a: guest("a", "Ann", { assignedTableId: "t1", dietary: "vegan", rsvpStatus: "declined" }) });
    const { nudge, doc } = applied(after, "declined:a");
    expect(nudge.title).toBe("Ann can't come");
    expect(nudge.questions.map((q) => q.ask)).toEqual(["Free Ann's seat at Table 1?", "Take Ann out of the group shots?"]);
    expect(readGuests(doc).a!.assignedTableId).toBeNull();
    expect(readSeating(doc).tables.t1!.assignedGuestIds.filter(Boolean)).toEqual([]);
    expect(readShots(doc).sections[0]!.shots[0]!.members).toEqual([{ kind: "guest", ref: "b" }]);
    expect(readCrew(doc).jobs.map((j) => j.label)).toContain("Tell the caterer Ann is no longer coming");
  });

  it("leaves what was answered no as it was", () => {
    const after = change(BASE, "guests", { ...(BASE.guests as Raw), a: guest("a", "Ann", { assignedTableId: "t1", rsvpStatus: "declined" }) });
    const { doc } = applied(after, "declined:a", false);
    expect(readGuests(doc).a!.assignedTableId).toBe("t1");
  });

  it("tells whoever works a moment that moved, once each", () => {
    const after = change(BASE, "timeline", { lanes: ["Main day"], blocks: [block("c", "Ceremony", 780), block("d", "Drinks", 870)] });
    const [nudge] = run(after);
    expect(nudge!.title).toBe("Drinks now starts at 14:30");
    expect(nudge!.tasks).toEqual(["Tell Sam: Drinks at 14:30", "Tell Snap Photography: Drinks at 14:30"]);
  });

  it("tells the officiant when the ceremony moves, and once they are named", () => {
    const named = change(BASE, "ceremony", { blockId: "c", officiant: "Mrs Ada Jones, the registrar" });
    expect(run(named)[0]!.tasks).toEqual(["Confirm the ceremony time and place with Mrs Ada Jones", "Send Mrs Ada Jones the order of service"]);
    const moved = change(named, "timeline", { lanes: ["Main day"], blocks: [block("c", "Ceremony", 810), block("d", "Drinks", 840)] });
    expect(nudgesFor(migrate(named), migrate(moved))[0]!.tasks).toEqual(["Tell Mrs Ada Jones: Ceremony at 13:30"]);
  });

  it("offers more seats to a table this change overfilled", () => {
    const after = change(BASE, "seating", { tables: { t1: { id: "t1", label: "Table 1", capacity: 2, assignedGuestIds: ["a", "b", "c"] } } });
    const { doc } = applied(after, "overfull:t1");
    expect(readSeating(doc).tables.t1!.capacity).toBe(3);
  });

  it("asks who brings a new box, and what a supplier's agreed cost leaves to do", () => {
    const boxed = change(BASE, "boxes", { boxes: [{ id: "bx", number: 1, name: "Lawn", items: [], blockId: null, personIds: [], notes: "" }] });
    expect(run(boxed)[0]!.tasks).toEqual(["Choose who brings Box 1 (Lawn)"]);
    const crew = BASE.crew as { teams: Raw[] };
    const agreed = change(BASE, "crew", { ...crew, teams: [{ ...crew.teams[0], cost: 1200 }] });
    expect(run(agreed)[0]!.tasks).toEqual(["Pay Snap Photography's deposit", "Ask Snap Photography when the balance is due"]);
  });

  it("offers to let the drinks follow the guest list once it moves away from a typed number", () => {
    const typed = change(BASE, "bar", { people: 2 });
    const after = change(typed, "guests", { ...(BASE.guests as Raw), c: guest("c", "Cy") });
    const nudge = nudgesFor(migrate(typed), migrate(after))[0]!;
    expect(nudge.title).toBe("3 guests coming; the drinks are for 2");
    const entries = applyNudge(after, nudge, { tasks: [], yes: nudge.questions });
    expect(readBar(migrate(entries.reduce((raw, [s, v]) => mergeSlice(raw, s, v), after))).people).toBeNull();
  });
});
