// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, test } from "vitest";
import { emptyKnotwork, migrate } from "@jfrusher/knotwork";
import { resolvedDay } from "@/lib/model/slices";
import { formatClock } from "@/lib/minutes";
import { withTool } from "@/lib/model/toolbox";
import { arrivals, contacts, dayClock, findBoxes, findGuests, nowAndNext, runLate, runningOrder, walkingOrder } from "./binder";

const raw = JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8"));
const doc = migrate(raw);
const blocks = runningOrder(doc);

describe("the day, in a pocket", () => {
  it("keeps the running order soonest first", () => {
    expect(blocks).toHaveLength(27);
    expect(blocks[0]).toMatchObject({ label: "Florist install", startMin: 420 });
  });

  it("reads the venue's clock, whatever the phone's own time zone", () => {
    // 12:45 UTC is 13:45 at the venue, an hour ahead in June.
    const clock = dayClock(doc, blocks, Date.parse("2028-06-01T12:45:00Z"));
    expect(clock).toEqual({ phase: "on", minute: 825, daysAway: 0 });
    const { now, next } = nowAndNext(blocks, clock.minute);
    expect(now.map((block) => block.label)).toEqual(["Ceremony"]);
    expect(next.map((block) => block.label)).toEqual(["Confetti", "Drinks reception", "Group photographs"]);
  });

  it("says how far off the day is before it, and that it is over after", () => {
    expect(dayClock(doc, blocks, Date.parse("2028-05-31T12:00:00Z"))).toMatchObject({ phase: "before", daysAway: 1 });
    expect(dayClock(doc, blocks, Date.parse("2028-06-02T02:00:00Z")).phase).toBe("after");
  });

  it("lists everyone there is a number for, once each", () => {
    const found = contacts(doc);
    expect(found).toHaveLength(6);
    expect(found[0]).toEqual({ name: "Eleanor Vane Photography", role: "photographer", phone: "07700 900141" });
  });

  it("finds a guest who is coming, and where they sit", () => {
    const found = findGuests(doc, "zainab");
    expect(found.map((guest) => guest.name)).toEqual(["Zainab Lindqvist", "Zainab Raghunathan", "Zainab Thistlewood"]);
    expect(found[2]!.table).toBe("No table yet");
    expect(findGuests(doc, "zainab lind")).toHaveLength(1);
  });
});

describe("finding a box on the day", () => {
  it("finds a box by its name or by what is in it, and says where it is going", () => {
    const ceremony = blocks.find((block) => block.label === "Ceremony")!;
    const where = `${ceremony.location}, by ${formatClock(ceremony.startMin)}`;
    expect(findBoxes(doc, "rings")).toEqual([
      { key: "box-rings", box: "The rings and the paperwork", item: null, where },
      { key: expect.stringContaining("box-rings:"), box: "The rings and the paperwork", item: "The rings", where },
    ]);
    expect(findBoxes(doc, "")).toEqual([]);
  });

  it("finds nothing in Boxes when the Boxes tool is hidden", () => {
    expect(findBoxes(migrate({ ...raw, tools: withTool(raw, "boxes", false) }), "rings")).toEqual([]);
  });
});

describe("the walking order, on the day", () => {
  const raw = () => JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8"));

  it("is the processional in order, under the ceremony's block, with names and music", () => {
    const walk = walkingOrder(doc)!;
    expect(walk.blockId).toBe("blk-ceremony");
    expect(walk.groups[0]).toMatchObject({ cue: "In place before the music starts", song: null });
    expect(walk.groups[1]!.song).toBe("Air on the G String — J. S. Bach");
    expect(walk.groups[1]!.names.length).toBeGreaterThan(0);
  });

  it("is nothing while Ceremony is hidden", () => {
    const r = raw();
    expect(walkingOrder(migrate({ ...r, tools: withTool(r, "ceremony", false) }))).toBeNull();
  });

  it("is nothing with no processional", () => {
    const r = raw();
    expect(walkingOrder(migrate({ ...r, ceremony: { ...r.ceremony, processional: [] } }))).toBeNull();
  });
});

describe("the walking order with the ceremony on no part of the day", () => {
  it("is still given, with no block to sit under", () => {
    const r = JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8"));
    for (const blockId of [null, "blk-gone"]) {
      const walk = walkingOrder(migrate({ ...r, ceremony: { ...r.ceremony, blockId } }))!;
      expect(walk.blockId).toBeNull();
      expect(walk.groups.length).toBeGreaterThan(0);
    }
  });
});

test("running late moves what has not started, and leaves what has", () => {
  const block = (id: string, anchorMin: number | null, lane = "main") => ({ id, label: id, durationMin: 30, anchorMin, gapMin: 0, bufferMin: 0, lane, tags: [], location: "", notes: "", outputs: [] });
  const day = { ...emptyKnotwork(), timeline: { blocks: [block("ceremony", 840), block("drinks", null), block("photos", null), block("dinner", 1020), block("band", 900, "music")] } as Record<string, unknown> };
  const moved = { ...day, timeline: runLate(day, 850, 10) as unknown as Record<string, unknown> };
  // 14:10, during the ceremony.
  expect(Object.fromEntries(resolvedDay(moved).map((entry) => [entry.id, entry.startMin]))).toEqual({ ceremony: 840, drinks: 880, photos: 910, dinner: 1030, band: 910 });
});

test("running late still moves what follows a moment inside something already running", () => {
  const block = (id: string, anchorMin: number | null, durationMin: number) => ({ id, label: id, durationMin, anchorMin, gapMin: 0, bufferMin: 0, lane: "main", tags: [], location: "", notes: "", outputs: [] });
  const day = { ...emptyKnotwork(), timeline: { blocks: [block("reception", 840, 60), block("confetti", 860, 0), block("speeches", null, 30)] } as Record<string, unknown> };
  const moved = { ...day, timeline: runLate(day, 850, 10) as unknown as Record<string, unknown> };
  expect(Object.fromEntries(resolvedDay(moved).map((entry) => [entry.id, entry.startMin]))).toEqual({ reception: 840, confetti: 870, speeches: 910 });
});

test("a supplier whose number is only in the Timeline can still be rung when late", () => {
  const teams = raw.crew.teams.map((team: object) => ({ ...team, phone: "" }));
  expect(arrivals(migrate({ ...raw, crew: { ...raw.crew, teams } }))[0]).toMatchObject({ tag: "florist", phone: "07700 900455" });
});

test("arrivals have the time on each supplier's card, with those the couple added themselves", () => {
  const teams = raw.crew.teams.map((team: { tag: string }) => (team.tag === "florist" ? { ...team, arrivalMin: 375 } : team));
  const due = arrivals(migrate({ ...raw, crew: { ...raw.crew, teams: [...teams, { id: "t-cake", tag: null, name: "Crumb Cakes", arrivalMin: 400 }] } }));
  expect(due.slice(0, 3).map(({ name, atMin }) => [name, atMin])).toEqual([["Ivy & Vane", 375], ["Crumb Cakes", 400], ["Eleanor Vane Photography", 465]]);
});
