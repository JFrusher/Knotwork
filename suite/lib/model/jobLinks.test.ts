// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { migrate } from "@jfrusher/knotwork";
import { helperSheet } from "@/lib/helpers/helperSheet";
import { helperSheetSchema } from "@/lib/helpers/schemas";
import { toTemplate } from "@/lib/data/template";
import { readCrew } from "./slices";
import { readSeats } from "./seats";
import { linkOptions, viewLinks, withLink, withoutLink } from "./jobLinks";
import { LINK_KINDS, type JobLinks } from "./types";

type Raw = Record<string, any>;
const fixture = () => JSON.parse(readFileSync(join(process.cwd(), "public", "fixtures", "example-wedding.knotwork.json"), "utf8")) as Raw;

/** The example wedding with the rings job linked to a box, a table and a seated guest's chair. */
function linked() {
  const raw = fixture();
  const [guestId] = [...readSeats(migrate(raw)).keys()] as [string];
  const box = raw.boxes.boxes[0];
  const job = raw.crew.jobs.find((entry: Raw) => entry.label === "Bring the rings");
  const links: JobLinks = {
    with: [{ kind: "box", ref: box.id }],
    at: [{ kind: "text", ref: "the porch" }],
    nextTo: [{ kind: "chair", ref: guestId }],
    also: [{ kind: "text", ref: "https://example.com/how-to" }],
  };
  job.links = links;
  return { raw, job, guestId, box, links };
}

describe("a job's links", () => {
  it("survive being read, and a job without them gains none", () => {
    const { raw, job, links } = linked();
    const jobs = readCrew(migrate(raw)).jobs;
    expect(jobs.find((entry) => entry.id === job.id)!.links).toEqual(links);
    expect(JSON.stringify(jobs.find((entry) => entry.id !== job.id))).not.toContain("links");
  });

  it("follow the guest to wherever they sit, and say when a thing has gone", () => {
    const { raw, guestId, links } = linked();
    const doc = migrate(raw);
    const seat = readSeats(doc).get(guestId)!;
    const view = viewLinks(doc, links)!;
    expect(view.find((entry) => entry.slot === "nextTo")!.found!.spot).toEqual({ tableId: seat.tableId, table: seat.table, seat: seat.seat });
    expect(view[0]!.found!.label).toContain("Box 1");
    raw.boxes.boxes = [];
    expect(viewLinks(migrate(raw), links)[0]!.found).toBeNull();
  });

  it("are added and taken away one slot at a time", () => {
    const one = withLink(undefined, "with", { kind: "text", ref: "a ladder" });
    expect(withLink(one, "with", { kind: "text", ref: "a ladder" }).with).toHaveLength(1);
    expect(withoutLink(one, "with", { kind: "text", ref: "a ladder" }).with).toEqual([]);
    expect(viewLinks(migrate(fixture()), withoutLink(one, "with", { kind: "text", ref: "a ladder" }))).toEqual([]);
  });

  it("reach the helper's sheet with the floor plan, and nobody else at the table", () => {
    const { raw, job, guestId } = linked();
    const doc = migrate(raw);
    const person = job.personIds[0] as string;
    const sheet = helperSheetSchema.parse(helperSheet(doc, person));
    const mine = sheet.jobs.find((entry) => entry.id === job.id)!.links!;
    expect(mine.things.map((thing) => thing.label)).toContain("the porch");
    expect(mine.things.find((thing) => thing.slot === "nextTo")!.label).toMatch(/’s chair$/);
    expect(mine.spot).not.toBeNull();
    expect(sheet.room!.tables.length).toBeGreaterThan(0);
    expect(sheet.room!.room.markSeat).toBe(true);
    expect(JSON.stringify(sheet.room)).not.toContain(guestId);
    expect(JSON.stringify(sheet.room)).not.toContain("assignedGuestIds");
  });

  it("take anything in any slot: every kind the example has can be picked and read back", () => {
    // The example has no labelled area of floor, so give it one.
    const raw = fixture();
    raw.seating.zones = { z1: { id: "z1", label: "Dance floor", x: 0, y: 0, width: 100, height: 100 } };
    const doc = migrate(raw);
    const options = linkOptions(doc);
    expect(new Set(options.map((option) => option.ref.kind))).toEqual(new Set(LINK_KINDS.filter((kind) => kind !== "text")));
    const links = options.reduce((all, option) => withLink(all, "also", option.ref), undefined as JobLinks | undefined);
    expect(viewLinks(doc, links).filter((entry) => !entry.found)).toEqual([]);
  });

  it("put no floor plan on a sheet with nothing linked to the room", () => {
    const doc = migrate(fixture());
    for (const person of readCrew(doc).people) expect(helperSheet(doc, person.id)!.room).toBeUndefined();
  });

  it("drop a guest's chair from a shared template", () => {
    const { raw, job } = linked();
    const kept = readCrew(toTemplate(raw)).jobs.find((entry) => entry.id === job.id)!.links!;
    expect(kept.nextTo).toEqual([]);
    expect(kept.with).toHaveLength(1);
  });
});
