import { expect, test } from "vitest";
import { SLICE_NAMES } from "@jfrusher/knotwork";
import { fingerprint } from "./fingerprint";
import { fingerprintParts, mergeCloudDocument } from "./mergeCloudDocument";

/** Every slice a stand-in value, so each is one whole part. */
function doc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: Record<string, unknown> = {};
  for (const slice of SLICE_NAMES) base[slice] = { owner: "base" };
  return { ...base, ...overrides };
}

/** A day published from the merged timeline — marked, so a test can tell it was. */
const publish = (raw: Record<string, unknown>) => ({ publishedFrom: raw["timeline"] });
const merge = (local: Record<string, unknown>, server: Record<string, unknown>, agreed: Record<string, string>) =>
  mergeCloudDocument(local, server, agreed, publish);

test("a slice changed only on the server is taken", () => {
  const base = doc();
  const server = doc({ stationery: { owner: "server" } });

  const result = merge(base, server, fingerprintParts(base));

  expect(result.raw.stationery).toEqual({ owner: "server" });
  expect(result.conflicts).toEqual([]);
  expect(result.agreed.stationery).toBe(fingerprint({ owner: "server" }));
});

test("a slice changed only locally is kept, not overwritten", () => {
  const base = doc();
  const local = doc({ shots: { owner: "local" } });

  const result = merge(local, base, fingerprintParts(base));

  expect(result.raw.shots).toEqual({ owner: "local" });
  expect(result.conflicts).toEqual([]);
});

test("a slice changed on both sides is a conflict, and neither value is applied", () => {
  const base = doc();
  const agreed = fingerprintParts(base);
  const local = doc({ stationery: { owner: "local" } });
  const server = doc({ stationery: { owner: "server" } });

  const result = merge(local, server, agreed);

  expect(result.conflicts).toEqual([
    { key: "stationery", slice: "stationery", mine: { owner: "local" }, theirs: { owner: "server" } },
  ]);
  expect(result.raw.stationery).toEqual({ owner: "local" });
  expect(result.agreed.stationery).toBe(agreed.stationery);
  expect(result.adopted).toBe(false);
});

test("a document unchanged on both sides is left alone, agreed, and not adopted", () => {
  const base = doc();
  const result = merge(base, base, fingerprintParts(base));

  expect(result.conflicts).toEqual([]);
  expect(result.raw).toEqual(base);
  expect(result.agreed.event).toBe(fingerprint(base.event));
  expect(result.adopted).toBe(false);
});

test("the baseline covers every part, and never the published day", () => {
  const agreed = fingerprintParts(doc());
  expect(Object.keys(agreed)).not.toContain("day");
  expect(Object.keys(agreed)).toContain("event");
});

test("a top-level key only the server has survives the merge", () => {
  // A slice belonging to a tool a newer build of the suite added. Dropping it
  // here would push it away.
  const base = doc();
  const server = doc({ favours: { owner: "a newer build" } });

  const result = merge(base, server, fingerprintParts(base));

  expect(result.raw.favours).toEqual({ owner: "a newer build" });
  expect(result.adopted).toBe(true);
});

test("two people at work never have to choose between their tallies: the larger of each count is kept", () => {
  const base = doc({ tally: { minutes: { seating: 1 } } });
  const local = doc({ tally: { minutes: { seating: 6 }, days: ["2026-12-02"] } });
  const server = doc({ tally: { minutes: { seating: 2, guests: 4 }, days: ["2026-12-01"] } });

  const result = merge(local, server, fingerprintParts(base));

  expect(result.conflicts).toEqual([]);
  expect(result.raw.tally).toMatchObject({ minutes: { seating: 6, guests: 4 }, days: ["2026-12-01", "2026-12-02"] });
  expect(result.agreed.tally).toBe(fingerprint(server.tally));
  expect(result.adopted).toBe(true);
});

// Record by record ------------------------------------------------------------

const guest = (id: string, rsvpStatus: string) => ({ id, firstName: id, rsvpStatus });

test("two people changing two different guests both keep their change", () => {
  const base = doc({ guests: { ada: guest("ada", "pending"), alan: guest("alan", "pending") } });
  const local = doc({ guests: { ada: guest("ada", "confirmed"), alan: guest("alan", "pending") } });
  const server = doc({ guests: { ada: guest("ada", "pending"), alan: guest("alan", "declined") } });

  const result = merge(local, server, fingerprintParts(base));

  expect(result.conflicts).toEqual([]);
  expect(result.raw.guests).toEqual({ ada: guest("ada", "confirmed"), alan: guest("alan", "declined") });
  expect(result.adopted).toBe(true);
});

test("two people changing the same guest differently is a conflict about that guest alone", () => {
  const base = doc({ guests: { ada: guest("ada", "pending"), alan: guest("alan", "pending") } });
  const local = doc({ guests: { ada: guest("ada", "confirmed"), alan: guest("alan", "pending") } });
  const server = doc({ guests: { ada: guest("ada", "declined"), alan: guest("alan", "confirmed") } });

  const result = merge(local, server, fingerprintParts(base));

  expect(result.conflicts.map((conflict) => conflict.key)).toEqual(["guests/ada"]);
  expect(result.raw.guests).toEqual({ ada: guest("ada", "confirmed"), alan: guest("alan", "confirmed") });
});

test("a guest added on each side are both kept", () => {
  const base = doc({ guests: { ada: guest("ada", "pending") } });
  const local = doc({ guests: { ada: guest("ada", "pending"), alan: guest("alan", "pending") } });
  const server = doc({ guests: { ada: guest("ada", "pending"), grace: guest("grace", "pending") } });

  const result = merge(local, server, fingerprintParts(base));

  expect(result.conflicts).toEqual([]);
  // Each goes in after the guest it followed on its own side, as blocks do.
  expect(Object.keys(result.raw.guests as object)).toEqual(["ada", "grace", "alan"]);
});

test("a guest removed on one side is removed; removed on one and changed on the other is asked", () => {
  const base = doc({ guests: { ada: guest("ada", "pending"), alan: guest("alan", "pending") } });
  const server = doc({ guests: { alan: guest("alan", "pending") } });

  expect(merge(base, server, fingerprintParts(base)).raw.guests).toEqual({ alan: guest("alan", "pending") });

  const local = doc({ guests: { ada: guest("ada", "confirmed"), alan: guest("alan", "pending") } });
  const result = merge(local, server, fingerprintParts(base));
  expect(result.conflicts).toEqual([
    { key: "guests/ada", slice: "guests", mine: guest("ada", "confirmed"), theirs: undefined },
  ]);
});

const timeline = (blocks: Array<{ id: string; label: string }>) => ({ lanes: ["Main day"], blocks });

test("a block added on each side lands where it was added, and the day is published again", () => {
  const base = doc({ timeline: timeline([{ id: "a", label: "Ceremony" }, { id: "b", label: "Dinner" }]) });
  const local = doc({
    timeline: timeline([{ id: "a", label: "Ceremony" }, { id: "b", label: "Dinner" }, { id: "c", label: "Dancing" }]),
  });
  const server = doc({
    timeline: timeline([{ id: "a", label: "Ceremony" }, { id: "s", label: "Drinks" }, { id: "b", label: "Dinner" }]),
  });

  const result = merge(local, server, fingerprintParts(base));

  expect(result.conflicts).toEqual([]);
  const merged = result.raw.timeline as { blocks: Array<{ id: string }> };
  expect(merged.blocks.map((block) => block.id)).toEqual(["a", "s", "b", "c"]);
  // Neither side's own timeline, so neither side's published day will do.
  expect(result.raw.day).toEqual({ publishedFrom: result.raw.timeline });
});

test("a reorder made only on the server is taken, with the day that goes with it", () => {
  const base = doc({ timeline: timeline([{ id: "a", label: "A" }, { id: "b", label: "B" }]), day: { from: "base" } });
  const server = doc({ timeline: timeline([{ id: "b", label: "B" }, { id: "a", label: "A" }]), day: { from: "server" } });

  const result = merge(base, server, fingerprintParts(base));

  expect((result.raw.timeline as { blocks: Array<{ id: string }> }).blocks.map((block) => block.id)).toEqual(["b", "a"]);
  expect(result.raw.day).toEqual({ from: "server" });
  expect(result.adopted).toBe(true);
});

test("the day is this side's own when the timeline and the event are", () => {
  const base = doc({ timeline: timeline([{ id: "a", label: "A" }]), day: { from: "mine" } });
  const server = doc({ timeline: timeline([{ id: "a", label: "A" }]), day: { from: "theirs" }, stationery: { owner: "server" } });

  expect(merge(base, server, fingerprintParts(base)).raw.day).toEqual({ from: "mine" });
});

const box = (id: string, packed: boolean) => ({ id, number: 1, name: id, items: [{ id: `${id}-item`, label: "Shoes", quantity: 1, packed }] });

test("two people packing two different boxes both keep what they ticked", () => {
  const base = doc({ boxes: { boxes: [box("ready", false), box("overnight", false)] } });
  const local = doc({ boxes: { boxes: [box("ready", true), box("overnight", false)] } });
  const server = doc({ boxes: { boxes: [box("ready", false), box("overnight", true)] } });

  const result = merge(local, server, fingerprintParts(base));

  expect(result.conflicts).toEqual([]);
  expect(result.raw.boxes).toEqual({ boxes: [box("ready", true), box("overnight", true)] });
});

const moment = (id: string, words: string) => ({ id, kind: "reading", title: id, words });

test("two people writing two different readings both keep what they wrote, and the processional with them", () => {
  const walking = [{ id: "w1", label: "The couple" }];
  const base = doc({ ceremony: { kind: "civil", processional: walking, order: [moment("first", ""), moment("second", "")] } });
  const local = doc({ ceremony: { kind: "civil", processional: walking, order: [moment("first", "Sonnet 116"), moment("second", "")] } });
  const server = doc({ ceremony: { kind: "civil", processional: walking, order: [moment("first", ""), moment("second", "The Owl and the Pussycat")] } });

  const result = merge(local, server, fingerprintParts(base));

  expect(result.conflicts).toEqual([]);
  expect(result.raw.ceremony).toEqual({
    kind: "civil",
    processional: walking,
    order: [moment("first", "Sonnet 116"), moment("second", "The Owl and the Pussycat")],
  });
});

test("an example mark the server no longer has is not put back by a device that still holds it", () => {
  const marked = doc({ exampleWedding: true });
  const server = doc();

  const result = merge(marked, server, fingerprintParts(marked));

  expect(result.raw).not.toHaveProperty("exampleWedding");
  expect(result.agreed).not.toHaveProperty("exampleWedding");
  expect(result.adopted).toBe(true);
});

test("an example mark set only here is kept", () => {
  const base = doc();

  const result = merge(doc({ exampleWedding: true }), base, fingerprintParts(base));

  expect(result.raw.exampleWedding).toBe(true);
});

test("an example mark taken off only here stays off", () => {
  const marked = doc({ exampleWedding: true });

  const result = merge(doc(), marked, fingerprintParts(marked));

  expect(result.raw).not.toHaveProperty("exampleWedding");
});

test("the server storing a part with its keys in another order is not a change", () => {
  // Postgres jsonb keeps keys sorted by length, then alphabetically, so what
  // the server hands back is never in the order this side wrote it.
  const pushed = doc({ event: { coupleNames: "a", date: "d" } });
  const stored = doc({ event: { date: "d", coupleNames: "a" } });
  const local = doc({ event: { coupleNames: "ab", date: "d" } });

  const result = merge(local, stored, fingerprintParts(pushed));

  expect(result.conflicts).toEqual([]);
  expect(result.raw.event).toEqual({ coupleNames: "ab", date: "d" });
});

/** What any tool's save does to every guest: the fields newer than the record are filled in, empty. */
const filledIn = (guest: Record<string, unknown>) => ({ ...guest, knownAs: "", gift: "", thankedOn: "", plusOneOf: null });
const sam = { id: "g1", firstName: "Sam", tags: [] };
const priya = { id: "g2", firstName: "Priya", tags: [] };

test("a guest list replaced on the account is taken whole, though this device had filled in every guest's empty fields", () => {
  const before = { guests: { g1: sam, g2: priya } };
  const mine = { guests: { g1: filledIn(sam), g2: filledIn(priya) } };
  const theirs = { guests: { n1: { ...sam, id: "n1" }, n2: { ...priya, id: "n2" } } };
  const merged = mergeCloudDocument(mine, theirs, fingerprintParts(before), () => undefined);
  expect(merged.conflicts).toEqual([]);
  expect(merged.raw["guests"]).toEqual(theirs.guests);
});

test("a guest really edited here and removed there is still asked about", () => {
  const before = { guests: { g1: sam, g2: priya } };
  const mine = { guests: { g1: { ...filledIn(sam), notes: "Near the door" }, g2: filledIn(priya) } };
  const merged = mergeCloudDocument(mine, { guests: {} }, fingerprintParts(before), () => undefined);
  expect(merged.conflicts.map((c) => c.key)).toEqual(["guests/g1"]);
});

test("clearing a field is a change, and so is being invited to nothing", () => {
  const guest = { ...sam, notes: "Near the door" };
  const agreed = fingerprintParts({ guests: { g1: guest } });
  expect(fingerprintParts({ guests: { g1: { ...guest, notes: "" } } })).not.toEqual(agreed);
  expect(fingerprintParts({ guests: { g1: { ...guest, invitedTo: [] } } })).not.toEqual(agreed);
});

test("an agreement stored before empty fields were ignored still counts", () => {
  const guest = filledIn(sam);
  const agreed = { ...fingerprintParts({ guests: { g1: guest } }), "guests/g1": fingerprint(guest) };
  const merged = mergeCloudDocument({ guests: { g1: guest } }, { guests: { g1: { ...guest, notes: "Vegan" } } }, agreed, () => undefined);
  expect(merged.conflicts).toEqual([]);
  expect((merged.raw["guests"] as Record<string, { notes?: string }>)["g1"]?.notes).toBe("Vegan");
});

const table = (seated: Array<string | null>, seatMode = "table") => ({ label: "t", capacity: 8, seatMode, assignedGuestIds: seated });
const wedding = (guests: string[], t1: unknown, t2: unknown) => ({
  guests: Object.fromEntries(guests.map((id) => [id, { id }])),
  seating: { tables: { t1, t2 } },
});
const seats = (raw: Record<string, unknown>) =>
  Object.values((raw["seating"] as { tables: Record<string, { assignedGuestIds: unknown }> }).tables).map((t) => t.assignedGuestIds);
const mergeSeats = (mine: Record<string, unknown>, theirs: Record<string, unknown>, base: Record<string, unknown>) =>
  mergeCloudDocument(mine, theirs, fingerprintParts(base), () => undefined);

test("seats a guest once, where the account has them", () => {
  const base = wedding(["g"], table([]), table([]));
  const merged = mergeSeats(wedding(["g"], table(["g"]), table([])), wedding(["g"], table([]), table(["g"])), base);
  expect(seats(merged.raw)).toEqual([[], ["g"]]);
  expect(merged.adopted).toBe(true);
});

test("empties the chair of a guest the other side deleted, keeping the other seats' places", () => {
  const base = wedding(["g", "h"], table([null, null], "seat"), table([]));
  const mine = wedding(["g", "h"], table(["g", "h"], "seat"), table([]));
  const merged = mergeSeats(mine, wedding(["h"], table([null, null], "seat"), table([])), base);
  expect(seats(merged.raw)).toEqual([[null, "h"], []]);
});
