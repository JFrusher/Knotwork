import { migrate, type SliceName } from "@jfrusher/knotwork";
import { choices } from "@/lib/bar/actions";
import { daysUntil } from "@/lib/dates";
import { emptyBar, publishDay, readBar, readCeremony, readCrew, readTableSetups, readTimeline } from "@/lib/model/slices";
import type { SetupItem, ShotMember } from "@/lib/model/types";
import { withArrivals } from "@/lib/suppliers/arrivals";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { readSuite } from "@/apps/stationery/state/sliceBridge";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { SUITE_VERSION, storedPieces } from "@/apps/stationery/state/suite";

/**
 * What a planner keeps from one wedding to use in another, and how it goes
 * into the next: a card design without its rows, a running order without its
 * date or its suppliers' numbers, a room without its guests, a checklist
 * without its dates — each task kept as so many days before the day — a
 * ceremony — its order of service and processional, with roles, music and
 * readings and nobody named — a set of boxes
 * with what goes in each, but not who takes them or when, bar settings
 * without the guest count or what a couple already has, and how tables are laid
 * without which tables.
 *
 * Nothing personal leaves a wedding this way. Each kind is built from a
 * whitelist of what it is, never by removing what it is not, so a field a tool
 * adds later stays out until someone decides it belongs.
 */

export const KINDS = ["cards", "day", "room", "checklist", "processional", "boxes", "bar", "tables"] as const;

/** Kinds that add to a wedding rather than replace what it has, so ask nothing first. */
const ADDING = ["checklist", "boxes", "tables"] as const satisfies readonly Kind[];
export type Adding = (typeof ADDING)[number];
export const adds = (kind: Kind): kind is Adding => (ADDING as readonly Kind[]).includes(kind);
export type Kind = (typeof KINDS)[number];

export const KIND_NAMES: Record<Kind, string> = {
  cards: "Card design",
  day: "Running order",
  room: "Room",
  checklist: "Checklist",
  processional: "Ceremony",
  boxes: "Boxes",
  bar: "Bar settings",
  tables: "Table setups",
};

type Raw = Record<string, unknown>;

const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const record = (value: unknown): Raw => (isRecord(value) ? value : {});
const pick = (source: Raw, keys: readonly string[]): Raw =>
  Object.fromEntries(keys.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]));

/** What of one thing on a table is kept. */
const SETUP_ITEM = ["kind", "name", "x", "y", "width", "height", "turn", "colour", "brings"] as const;

/** A task as the library keeps it: what to do, and how long before the day, if it said. */
interface KeptTask {
  label: string;
  daysBefore: number | null;
}

/**
 * What of this wedding there is to keep as `kind`, or null when there is
 * nothing — no design yet, no blocks, no tables, no tasks.
 */
export function extract(kind: Kind, raw: Raw): Raw | null {
  switch (kind) {
    case "cards": {
      const stationery = record(raw["stationery"]);
      const pieces = storedPieces(stationery).filter((piece) => isRecord(piece["template"]));
      if (pieces.length === 0) return null;
      return {
        version: SUITE_VERSION,
        ...pick(stationery, ["uploadedIcons", "assetNames", "snapEnabled"]),
        // Each piece's design and what it is for, without the per-row tweaks or
        // the list: both are about this wedding's guests.
        pieces: pieces.map((piece) => {
          const { overrides: _overrides, ...template } = record(piece["template"]);
          const before = isRecord(piece["currentLook"]) ? piece["currentLook"] : null;
          const { overrides: _theirs, ...own } = record(before?.["template"]);
          // Said even when it is cards, so it replaces a booklet of the same id. The look is said for the same reason.
          return { ...pick(piece, ["id", "name", "card", "sheet", "designId"]), booklet: piece["booklet"] ?? null, currentLook: before && { ...before, template: own }, template };
        }),
      };
    }
    case "day": {
      const timeline = record(raw["timeline"]);
      const blocks = Array.isArray(timeline["blocks"]) ? timeline["blocks"] : [];
      if (blocks.length === 0) return null;
      const doc = migrate(raw);
      return {
        ...pick(timeline, ["lanes", "blocks", "outputs", "styles", "fonts"]),
        // Which supplier does what, without who they are or how to ring them.
        tagDetails: withArrivals(readTimeline(doc).tagDetails, readCrew(doc).teams).map(({ tag, arrivalMin }) => ({ tag, arrivalMin })),
      };
    }
    case "room": {
      const seating = record(raw["seating"]);
      const tables = record(seating["tables"]);
      if (Object.keys(tables).length === 0) return null;
      return {
        ...pick(seating, ["zones", "room", "wallElements", "pillars", "canvas", "settings"]),
        // Every chair empty: a seat-level table keeps its places, as nulls.
        tables: Object.fromEntries(
          Object.entries(tables).map(([id, table]) => {
            const seats = Array.isArray(record(table)["assignedGuestIds"]) ? (record(table)["assignedGuestIds"] as unknown[]) : [];
            return [id, { ...record(table), assignedGuestIds: record(table)["seatMode"] === "seat" ? seats.map(() => null) : [] }];
          }),
        ),
      };
    }
    case "checklist": {
      const jobs = Array.isArray(record(raw["crew"])["jobs"]) ? (record(raw["crew"])["jobs"] as unknown[]) : [];
      const date = typeof record(raw["event"])["date"] === "string" ? (record(raw["event"])["date"] as string) : "";
      const tasks: KeptTask[] = jobs
        .map(record)
        .filter((job) => (job["blockId"] ?? null) === null && typeof job["label"] === "string" && job["label"] !== "")
        .map((job) => {
          const dueOn = typeof job["dueOn"] === "string" ? job["dueOn"] : "";
          return { label: job["label"] as string, daysBefore: dueOn && date ? daysUntil(date, dueOn) : null };
        });
      return tasks.length > 0 ? { tasks } : null;
    }
    case "processional": {
      // A ceremony, kept under the name it had when it was only a processional
      // (the database knows the kind by that name). Read through Ceremony's own
      // reader, so an older ceremony is kept in the current shape.
      const ceremony = readCeremony(migrate(raw));
      if (ceremony.order.length === 0 && ceremony.processional.length === 0) return null;
      // Who walks or leads by what they are to the couple, or by the words
      // typed for them: never a guest, a family, a group or a role of this
      // wedding's own devising, none of which exist in another wedding.
      const portable = (members: ShotMember[]) => members.filter((member) => member.kind === "role" || member.kind === "text");
      return {
        kind: ceremony.kind,
        // Not the vows, which are the couple's own; not who approved what,
        // the notes, the officiant, the witnesses or the part of the day.
        order: ceremony.order.map((moment) => ({
          kind: moment.kind,
          title: moment.title,
          members: portable(moment.members),
          minutes: moment.minutes,
          cue: moment.cue,
          song: moment.song,
          words: moment.kind === "vows" ? "" : moment.words,
          author: moment.author,
          layout: moment.layout,
          guestNote: moment.guestNote,
          printWords: moment.printWords,
          printLyrics: moment.printLyrics,
        })),
        processional: ceremony.processional.map((group) => ({
          label: group.label,
          formation: group.formation,
          side: group.side,
          song: group.song,
          cue: group.cue,
          members: portable(group.members),
        })),
      };
    }
    case "bar": {
      // Read through the Bar's own reader, so only figures, shares, prices
      // and shops it knows are kept. Not how many are coming, the evening
      // guests or what this couple already has: those are this wedding's.
      const bar = readBar(migrate(raw));
      const { eveningGuests: _eveningGuests, ...figures } = bar.figures;
      const lines = Object.fromEntries(
        Object.entries(bar.lines)
          .map(([line, choice]) => [line, pick(choice as Raw, ["price", "shop"])] as const)
          .filter(([, choice]) => Object.keys(choice).length > 0),
      );
      const kept = { kind: bar.kind, crowd: bar.crowd, figures, mix: bar.mix, lines, wholeCases: bar.wholeCases };
      return choices({ ...emptyBar(), ...kept }) === 0 ? null : kept;
    }
    case "tables": {
      // How a table is laid, not which of this wedding's tables are.
      const { setups } = readTableSetups(migrate(raw));
      const items = (from: SetupItem[]) => from.map((item) => pick({ ...item }, SETUP_ITEM));
      return setups.length === 0 ? null : { setups: setups.map((setup) => ({ name: setup.name, ...pick({ ...setup }, ["cloth"]), place: items(setup.place), middle: items(setup.middle) })) };
    }
    case "boxes": {
      const boxes = Array.isArray(record(raw["boxes"])["boxes"]) ? (record(raw["boxes"])["boxes"] as unknown[]) : [];
      if (boxes.length === 0) return null;
      return {
        // What each box is and what goes in it. Not who takes it, which part
        // of the day it is for, what is packed or its notes: those are this
        // wedding's.
        boxes: boxes.map(record).map((box) => ({
          ...pick(box, ["number", "name"]),
          items: (Array.isArray(box["items"]) ? (box["items"] as unknown[]) : []).map(record).map((item) => pick(item, ["label", "quantity"])),
        })),
      };
    }
  }
}

/** An ISO date so many days before another. */
function daysBefore(iso: string, days: number): string {
  const when = new Date(`${iso}T12:00:00Z`);
  when.setUTCDate(when.getUTCDate() - days);
  return when.toISOString().slice(0, 10);
}

let counter = 0;
const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Everything that changes when `content` goes into a wedding: a new timeline is published again as the day. */
export function changesFor(kind: Kind, content: Raw, raw: Raw): Array<[SliceName, unknown]> {
  const entries = applyTo(kind, content, raw);
  if (entries.some(([slice]) => slice === "timeline")) {
    const next = migrate({ ...raw, ...Object.fromEntries(entries) });
    entries.push(["day", publishDay(next, readTimeline(next))]);
  }
  return entries;
}

/** The slices `content` itself goes into; the day is `changesFor`'s to add. */
export function applyTo(kind: Kind, content: Raw, raw: Raw): Array<[SliceName, unknown]> {
  switch (kind) {
    case "cards": {
      // The wedding's stationery as it stands, an older one brought up to
      // pieces first, so its combined cards are moved over rather than lost.
      const { pieces: held, ...sharedNow } = readSuite({ raw, doc: migrate(raw) }).suite;
      const { version: _version, pieces: _pieces, ...shared } = content;
      // One kept before pieces knew their design must not take on the replaced piece's.
      const kept = storedPieces(content).map((piece) => ({
        designId: undefined,
        currentLook: null,
        ...pick(piece, ["id", "name", "card", "sheet", "template", "designId", "currentLook", "booklet"]),
      })) as Raw[];
      const keptById = new Map(kept.map((piece) => [piece["id"], piece]));
      // The kept design replaces the pieces it has; every other piece of this
      // wedding stays. A piece it already has keeps who shares a card and what
      // was printed; a new one has nobody combined yet.
      const pieces = [
        ...held.map((piece) => ({ ...piece, ...keptById.get(piece.id) })),
        ...kept
          .filter((piece) => !held.some((own) => own.id === piece["id"]))
          .map((piece) => ({ merged: {}, printed: null, ...piece })),
      ];
      return [
        [
          "stationery",
          {
            ...sharedNow,
            ...pick(shared, ["uploadedIcons", "assetNames", "snapEnabled"]),
            version: SUITE_VERSION,
            savedAt: null,
            pieces,
          },
        ],
      ];
    }
    case "day":
    {
      // The plan's arrivals replace those on the cards of the suppliers it has.
      const crew = record(raw["crew"]);
      const planned = new Set((Array.isArray(content["tagDetails"]) ? content["tagDetails"] : []).map((detail) => record(detail)["tag"]));
      const teams = (Array.isArray(crew["teams"]) ? crew["teams"] : []).map(record);
      const replaced = teams.filter((team) => team["arrivalMin"] !== undefined && planned.has(team["tag"]));
      return [
        ["timeline", { ...record(raw["timeline"]), ...content }],
        ...(replaced.length === 0
          ? []
          : [["crew", { ...crew, teams: teams.map((team) => (replaced.includes(team) ? { ...team, arrivalMin: undefined } : team)) }] as [SliceName, unknown]]),
      ];
    }
    case "room": {
      // The old tables go, so nobody is at one: every guest is unseated.
      const guests = Object.fromEntries(
        Object.entries(record(raw["guests"])).map(([id, guest]) => [id, { ...record(guest), assignedTableId: null, assignedSeatId: null }]),
      );
      return [
        ["seating", { ...record(raw["seating"]), ...content }],
        ["guests", guests],
      ];
    }
    case "checklist": {
      const crew = record(raw["crew"]);
      const jobs = Array.isArray(crew["jobs"]) ? (crew["jobs"] as Raw[]) : [];
      const date = typeof record(raw["event"])["date"] === "string" ? (record(raw["event"])["date"] as string) : "";
      const have = new Set(jobs.filter((job) => (job["blockId"] ?? null) === null).map((job) => String(job["label"]).toLowerCase()));
      const added = (content["tasks"] as KeptTask[])
        .filter((task) => !have.has(task.label.toLowerCase()))
        .map((task) => ({
          id: newId("j"),
          blockId: null,
          label: task.label,
          notes: "",
          teamId: null,
          personIds: [],
          status: "todo",
          dueOn: date && task.daysBefore !== null ? daysBefore(date, task.daysBefore) : "",
        }));
      return [["crew", { ...crew, jobs: [...jobs, ...added] }]];
    }
    case "boxes": {
      // Added, as the usual boxes are: only boxes this wedding has no box of
      // that name for, numbered on from its highest, nothing yet packed.
      const current = record(raw["boxes"]);
      const boxes = Array.isArray(current["boxes"]) ? (current["boxes"] as Raw[]) : [];
      const have = new Set(boxes.map((box) => String(box["name"] ?? "").trim().toLowerCase()));
      let number = boxes.reduce((highest, box) => Math.max(highest, typeof box["number"] === "number" ? box["number"] : 0), 0);
      const added = (content["boxes"] as Raw[])
        .filter((box) => !have.has(String(box["name"] ?? "").trim().toLowerCase()))
        .map((box) => ({
          id: newId("box"),
          number: ++number,
          name: box["name"],
          items: (box["items"] as Raw[]).map((item) => ({ id: newId("item"), label: item["label"], quantity: item["quantity"], packed: false })),
          blockId: null,
          personIds: [],
          notes: "",
        }));
      return [["boxes", { ...current, boxes: [...boxes, ...added] }]];
    }
    case "tables": {
      // Added, laid on no table yet. One already here the same is left; one that only shares a
      // name (a starter the couple left as it came) is added beside it with a number.
      const current = record(raw["tableSetups"]);
      const setups = Array.isArray(current["setups"]) ? (current["setups"] as Raw[]) : [];
      const named = (setup: Raw) => String(setup["name"] ?? "").trim().toLowerCase();
      const laid = (setup: Raw) => JSON.stringify([setup["cloth"] ?? "", ...[setup["place"], setup["middle"]].map((from) => (from as Raw[] | undefined)?.map((item) => pick(item, SETUP_ITEM)))]);
      const items = (from: unknown) => (from as Raw[]).map((item) => ({ ...item, id: newId("item") }));
      const added: Raw[] = [];
      // One they already had, now taken from a venue: it learns where to look for changes.
      const linked = new Map<Raw, unknown>();
      for (const setup of content["setups"] as Raw[]) {
        const here = [...setups, ...added];
        // Their name, or the number an earlier use of the library gave it.
        const same = (own: Raw) => [named(own), named(own).replace(/ \(\d+\)$/, "")].includes(named(setup));
        const twin = here.find((own) => same(own) && laid(own) === laid(setup));
        if (twin) {
          if (setup["from"]) linked.set(twin, setup["from"]);
          continue;
        }
        let name = String(setup["name"]);
        for (let n = 2; here.some((own) => named(own) === name.trim().toLowerCase()); n++) name = `${String(setup["name"])} (${n})`;
        added.push({ id: newId("setup"), name, ...pick(setup, ["cloth", "from"]), place: items(setup["place"]), middle: items(setup["middle"]), tableIds: [] });
      }
      const kept = [...setups, ...added].map((own) => (linked.has(own) ? { ...own, from: linked.get(own) } : own));
      return [["tableSetups", { ...current, setups: kept }]];
    }
    case "bar": {
      // The settings replace this wedding's; its head count, its evening
      // guests and what it already has stay.
      const current = readBar(migrate(raw));
      const evening = current.figures.eveningGuests;
      const lines = { ...(content["lines"] as Raw) };
      for (const [line, choice] of Object.entries(current.lines)) {
        if (choice.have !== undefined) lines[line] = { ...record(lines[line]), have: choice.have };
      }
      return [
        [
          "bar",
          {
            ...record(raw["bar"]),
            ...content,
            people: current.people,
            figures: { ...(content["figures"] as Raw), ...(evening === undefined ? {} : { eveningGuests: evening }) },
            lines,
          },
        ],
      ];
    }
    case "processional": {
      // The order and the processional replace this wedding's; its officiant,
      // witnesses, notes and part of the day stay, as does nothing approved.
      const { order: _order, ...current } = record(raw["ceremony"]);
      const processional = (content["processional"] as Raw[]).map((group) => ({ ...group, id: newId("walk") }));
      // One kept before ceremonies had an order has none: leaving it out has
      // the processional read into an order, as an older wedding's is.
      const order = Array.isArray(content["order"])
        ? { order: (content["order"] as Raw[]).map((moment) => ({ ...moment, id: newId("moment"), approved: false, notes: "" })) }
        : {};
      return [["ceremony", { ...current, kind: content["kind"] ?? current["kind"], ...order, processional }]];
    }
  }
}
