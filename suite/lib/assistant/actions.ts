import type { Knotwork } from "@jfrusher/knotwork";
import { seatGuests, type GuestSlices } from "@/lib/guests/edit";
import { addTask, patchJob } from "@/lib/model/crewActions";
import { longDate, todayIso } from "@/lib/dates";
import { realDate } from "./drafts";
import { calendar, message, type Reach } from "./reach";
import type { Outgoing } from "@/lib/outbox/outbox";
import { crewTexts, planningDate, signature, supplierDesk } from "./outward";
import { fold } from "./mentions";
import { layTables } from "./lay";
import { hiddenToolIds } from "@/lib/model/toolbox";
import { editSite, type SiteChange } from "./site";
import { addJobs, addMoments, fillBar, saveBrief, readQuote, seedBoxes, describeRule } from "./makers";
import { dietaryLabel, dietaryNeeds } from "@/lib/model/dietary";
import { guestName, isComing, personName, readCrew, readGuests, readSeating, readTimeline, resolvedDay } from "@/lib/model/slices";
import type { Guest, Job, Seating, Table } from "@/lib/model/types";
import { isTask } from "@/lib/checklist/checklist";
import { households, waitingGuests } from "@/lib/rsvp/chase";
import type { SliceName } from "@jfrusher/knotwork";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { planFrom } from "@/apps/seating/store/plan";
// oxlint-disable-next-line no-restricted-imports -- from before the rule; move into lib/ when next touched
import { makeId } from "@/apps/seating/utils/ids";
import { readSeatingBrief, type Emphasis, type NewRule } from "@/lib/seating/brief";
import { livePins } from "@/lib/seating/pins";
import { sideBySide, type Chair } from "@/lib/seating/neighbours";
import { solve, wishesMet, type SolveInput, type SolveResult } from "@jfrusher/knotwork/seating";
import type { Engine } from "@/lib/seating/useEngine";
import { useNewSeating } from "@/lib/seating/useNewSeating";
import { dining } from "@/lib/rsvp/dining";

/**
 * What Charis can offer to do, worked out here rather than by the model.
 *
 * The model only says which of these fits the conversation (`[[action:id]]`);
 * what changes, and why, is decided by these planners from the wedding as it
 * is now. So nothing the model writes ever reaches the document, the plan is
 * the same every time for the same wedding, and every one can be tested.
 */
export type ActionId =
  | "seat-unseated"
  | "separate-clashes"
  | "keep-company"
  | "reseat-all"
  | "clear-seating"
  | "crew-jobs"
  | "add-tasks"
  | "tick-tasks"
  | "caterer-list"
  | "chase-list"
  | "supplier-desk"
  | "crew-texts"
  | "planning-date"
  | "add-moments"
  | "add-jobs"
  | "save-brief"
  | "fill-bar"
  | "seed-boxes"
  | "read-quote"
  | "edit-site"
  | "lay-tables";

export interface Step {
  /** What this step is about (a guest's id, a job's, a task's label): the person can leave it out. */
  key: string;
  /** Who or what moves, by name: this is shown, never sent. */
  name: string;
  /** The guest who moves, when it is a guest: they land in gold on the floor plan. */
  guestId?: string;
  /** Where to: a table's label, a person's name. Null when there is nowhere. */
  to: string | null;
  /** The best reason, in a few words. */
  why: string;
  /** Ways to act on this step yourself: an email or a text already written, a call. */
  reach?: Reach[];
  /** The same message, to keep in To send: who by their place in the wedding, never by address. */
  outgoing?: { to: Outgoing["to"]; subject: string; body: string };
  /** The table it goes to: drawn in the card, and lit on the floor plan. */
  table?: { id: string; seated: number; capacity: number };
}

interface Base {
  id: ActionId;
  title: string;
  /** The button. */
  verb: string;
  steps: Step[];
  /** Said once it is done; also the undo label. */
  done: string;
  /** Ways out for the whole plan, such as every task in their calendar. */
  reach?: Reach[];
  /** Applying it changes chairs, whether or not anyone changes table. */
  reorders?: boolean;
  /** One line under the steps. */
  note?: string;
  /** With the new seating on: how the plan does on what the couple asked for. */
  wishes?: Wishes;
}

type Chairs = (table: Table) => readonly Chair[];
/** The chairs to give the guests of each table where two are wanted side by side. */
type Sides = Map<string, Array<string | null>>;

export interface Wishes {
  /** What was planned from, to ask why a wish was missed. */
  input: SolveInput;
  /** `index` is the wish's place in the seating brief's rules. */
  list: Array<{ index: number; words: string; met: boolean }>;
}

export type ActionPlan =
  | (Base & { kind: "write"; slices: (raw: Record<string, unknown>) => Array<[SliceName, unknown]> })
  | (Base & { kind: "copy"; text: string });

const ALL: ActionId[] = [
  "seat-unseated",
  "separate-clashes",
  "keep-company",
  "reseat-all",
  "clear-seating",
  "crew-jobs",
  "add-tasks",
  "tick-tasks",
  "caterer-list",
  "chase-list",
  "supplier-desk",
  "crew-texts",
  "planning-date",
  "add-moments",
  "add-jobs",
  "save-brief",
  "fill-bar",
  "seed-boxes",
  "read-quote",
  "edit-site",
  "lay-tables",
];

/** Offers Charis makes when asked, never ones she noticed: always possible, so never news. */
export const ON_REQUEST: ReadonlySet<ActionId> = new Set<ActionId>(["reseat-all", "clear-seating", "supplier-desk", "crew-texts", "planning-date", "tick-tasks", "fill-bar", "seed-boxes", "read-quote", "lay-tables"]);

export function isActionId(id: string): id is ActionId {
  return (ALL as string[]).includes(id);
}

/**
 * What the person has said that shapes a plan, through the conversation:
 * guests they want at a particular table, and a message Charis drafted with
 * `{name}` where each guest's first name goes.
 */
export interface Steer {
  /** A household's own reply link, when one is published: only the browser can make it. */
  replyLink?: (members: Guest[]) => string | null;
  /** Guest ids whose reply has arrived and is not yet in the list: they are not chased. */
  heard?: ReadonlySet<string>;
  /** Guest id to table id. */
  pins?: Record<string, string>;
  draft?: string;
  /** Tasks Charis drafted, names already back in: label and the ISO date to do it by. */
  tasks?: Array<[label: string, dueOn: string]>;
  /** Moments Charis drafted for the Timeline: the time, HH:MM, and what happens. */
  moments?: Array<[time: string, label: string]>;
  /** Jobs Charis drafted for blocks of the day: the block as it is on the Timeline, then the job. */
  jobs?: Array<[block: string, label: string]>;
  /** A quote Charis read: `supplier` (a team's id, or the name she read), `cost`, `deposit`, `due`. */
  quote?: Record<string, string>;
  /** Wishes Charis drafted for the seating plan, guests already as ids. */
  rules?: NewRule[];
  /** Changes Charis drafted for the website, names already back in. */
  site?: SiteChange[];
  /** Ways to lay tables: a setup's id or a ready-made one's, then a table's id, or "" for all of them. */
  lays?: Array<[how: string, tableId: string]>;
  /** What matters most in the seating plan, for this run only: the saved answer is not changed. */
  emphasis?: Emphasis;
  /** Steps the person unticked, by key: the plan is made again without them. */
  leave?: string[];
  /** Plans away from the page; a seating plan is null until it answers. Not given: planned here and now. */
  engine?: Engine;
  /** With the new engine: re-seat from an empty room rather than from the plan as it stands. */
  fresh?: boolean;
  /** With the new engine: where a table's chairs are, to seat two side by side. */
  chairs?: Chairs;
}

/**
 * An offer in Charis's words: `[[action:ID]]`, or for a seating plan she was
 * asked to change, `[[action:seat-unseated|G12>Table 4|G3>Top table]]`.
 */
export function offerIn(text: string): { id: ActionId; pins: Array<[code: string, table: string]> } | null {
  const match = /\[\[action:([a-z-]+)((?:\|[^\]|]+)*)\]\]/.exec(text);
  if (!match || !isActionId(match[1]!)) return null;
  const pins = match[2]!
    .split("|")
    .map((pin) => pin.split(">").map((part) => part.trim()))
    // `|label` alone is a pin with nothing after it: a task to tick off.
    .map((pin) => (pin.length === 1 ? [pin[0]!, ""] : pin))
    .filter((pin): pin is [string, string] => pin.length === 2 && Boolean(pin[0]));
  return { id: match[1]!, pins };
}

/** Codes and table labels, as Charis wrote them, to ids. What matches nothing is dropped. */
export function pinsFor(doc: Knotwork, ids: Record<string, string>, pins: Array<[string, string]>): Record<string, string> {
  const tables = Object.values(readSeating(doc).tables);
  const out: Record<string, string> = {};
  for (const [code, label] of pins) {
    const table = tables.find((t) => t.label.trim().toLowerCase() === label.toLowerCase());
    const guest = ids[code];
    if (guest && table) out[guest] = table.id;
  }
  return out;
}

/** Charis never moves a pinned guest by hand: those two actions treat them as guests to leave. */
const withPinned = (doc: Knotwork, leave: Set<string>) => new Set([...leave, ...Object.keys(livePins(doc))]);

export function planAction(id: ActionId, doc: Knotwork, steer: Steer = {}): ActionPlan | null {
  const leave = new Set(steer.leave);
  switch (id) {
    case "seat-unseated":
      return seatUnseated(doc, steer.pins ?? {}, leave, steer.emphasis, steer.engine, steer.chairs);
    case "separate-clashes":
      return separateClashes(doc, withPinned(doc, leave));
    case "keep-company":
      return keepCompany(doc, withPinned(doc, leave));
    case "reseat-all":
      return reseatAll(doc, leave, steer.emphasis, steer.engine, steer.fresh, steer.chairs);
    case "clear-seating":
      return clearSeating(doc, leave);
    case "crew-jobs":
      return crewJobs(doc, leave);
    case "add-tasks":
      return addTasks(doc, steer.tasks ?? [], leave);
    case "tick-tasks":
      return tickTasks(doc, steer.tasks ?? [], leave);
    case "caterer-list":
      return catererList(doc, leave);
    case "chase-list":
      return chaseList(doc, steer, leave);
    case "supplier-desk":
      return supplierDesk(doc, leave);
    case "crew-texts":
      return crewTexts(doc, leave);
    case "planning-date":
      return planningDate(doc, leave, todayIso());
    case "save-brief":
      return saveBrief(doc, steer.rules ?? [], leave);
    case "add-moments":
      return addMoments(doc, steer.moments ?? [], leave);
    case "add-jobs":
      return addJobs(doc, steer.jobs ?? [], leave);
    case "fill-bar":
      return fillBar(doc, leave);
    case "seed-boxes":
      return seedBoxes(doc, leave);
    case "read-quote":
      return readQuote(doc, steer.quote ?? {}, leave);
    case "edit-site":
      return editSite(doc, steer.site ?? [], leave);
    case "lay-tables":
      return layTables(doc, steer.lays ?? [], leave);
  }
}

/** What is on offer right now, for the model: the id and what it would do, no names. */
export function offers(doc: Knotwork, newSeating = useNewSeating.getState().on): Array<{ id: ActionId; does: string }> {
  return ALL.flatMap((id): Array<{ id: ActionId; does: string }> => {
    // Which tasks are done only the couple can say: on offer while any is open.
    if (id === "tick-tasks") return readCrew(doc).jobs.some(isOpenTask) ? [{ id, does: "Tick off checklist tasks they say are done" }] : [];
    // Which way is theirs to say too.
    if (id === "lay-tables") return !hiddenToolIds(doc).has("tables") && Object.keys(readSeating(doc).tables).length > 0 ? [{ id, does: "Lay their tables one of the ways in `laid`" }] : [];
    // The engine is too slow to run each time the list is made: the card plans when it is opened.
    if ((id === "seat-unseated" || id === "reseat-all") && newSeating) {
      const does = seatingOffer(id, doc);
      return does ? [{ id, does }] : [];
    }
    const plan = planAction(id, doc);
    return plan && plan.steps.some((step) => step.to !== null || plan.kind === "copy") ? [{ id, does: plan.title }] : [];
  });
}

// ── Seating ──────────────────────────────────────────────────────────────────

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const seatTitle = (placed: number, waiting: number) =>
  placed === waiting ? `Seat ${plural(placed, "guest")} by best judgement` : `Seat ${placed} of ${waiting} guests (the rest need more room)`;
const reseatTitle = (moving: number) => `Seat all ${plural(moving, "guest")} again from scratch`;
const GENTLE_TITLE = "Improve the seating, keeping most people where they are";

/** Whether a seating plan is worth offering, and its title, without making the plan. */
export function seatingOffer(id: "seat-unseated" | "reseat-all", doc: Knotwork): string | null {
  const seating = readSeating(doc);
  const tables = Object.values(seating.tables);
  if (id === "reseat-all") {
    const theirs = couplesTables(doc);
    const moving = dining(doc).filter((g) => {
      const table = g.assignedTableId ? seating.tables[g.assignedTableId] : undefined;
      return !table || !(chosen(table) || theirs.has(table.id));
    });
    return tables.length > 0 && moving.length >= 2 ? GENTLE_TITLE : null;
  }
  const waiting = dining(doc).filter((g) => g.assignedTableId === null).length;
  const taken = Object.values(readGuests(doc)).filter((g) => g.assignedTableId !== null && seating.tables[g.assignedTableId]).length;
  const free = tables.reduce((sum, t) => sum + t.capacity, 0) - taken;
  return waiting > 0 && free > 0 ? seatTitle(Math.min(waiting, free), waiting) : null;
}

/** Seats left at each table, tracked as a plan places people. */
function roomOf(seating: Seating, guests: Record<string, Guest>) {
  const at = new Map<string, string[]>();
  for (const table of Object.values(seating.tables)) at.set(table.id, []);
  for (const guest of Object.values(guests)) {
    if (guest.assignedTableId && at.has(guest.assignedTableId)) at.get(guest.assignedTableId)!.push(guest.id);
  }
  return at;
}

interface Fit {
  table: Table;
  score: number;
  why: string;
}

/** The best table for a guest given who is already where, or null if none has room. */
function bestTable(guest: Guest, seating: Seating, guests: Record<string, Guest>, at: Map<string, string[]>, top: ReadonlySet<string>, not?: string): Fit | null {
  const apart = new Set<string>();
  const together = new Set<string>();
  for (const constraint of seating.constraints) {
    const [a, b] = constraint.guestIds;
    const other = a === guest.id ? b : b === guest.id ? a : null;
    if (other) (constraint.kind === "apart" ? apart : together).add(other);
  }

  let best: Fit | null = null;
  for (const table of Object.values(seating.tables)) {
    const there = at.get(table.id)!.filter((id) => id !== guest.id);
    if (table.id === not || there.length >= table.capacity) continue;
    // A seat held by a guest who is not coming still counts as taken (`there`), but they are no company.
    const people = there.map((id) => guests[id]).filter((g): g is Guest => Boolean(g) && isComing(g));
    if (people.some((other) => apart.has(other.id))) continue;

    const family = guest.familyId ? people.filter((p) => p.familyId === guest.familyId).length : 0;
    const subgroup = guest.subgroupId ? people.filter((p) => p.subgroupId === guest.subgroupId).length : 0;
    const group = guest.groupId ? people.filter((p) => p.groupId === guest.groupId).length : 0;
    const partner = people.some((p) => p.id === guest.plusOneOf || p.plusOneOf === guest.id);
    const wanted = people.some((p) => together.has(p.id));
    const side = guest.side ? people.filter((p) => p.side === guest.side).length : 0;

    const score =
      (partner ? 50 : 0) +
      (wanted ? 40 : 0) +
      family * 8 +
      subgroup * 5 +
      group * 3 +
      side * 0.5 -
      (table.designation === "kids" ? 30 : 0) -
      // The couple's own table counts as the top table, marked or not.
      (table.designation === "top-table" || top.has(table.id) ? 20 : 0);

    const why = partner
      ? `with ${guest.plusOneOf ? "the guest they're coming with" : "their plus-one"}`
      : wanted
        ? "with someone they should sit with"
        : family > 0
          ? `with ${family} of their family`
          : group > 0
            ? `with ${group} from ${seating.groups[guest.groupId!]?.name ?? "their group"}`
            : apart.size > 0
              ? "has room, away from anyone to keep apart"
              : "has room";

    if (!best || score > best.score || (score === best.score && table.capacity - there.length > best.table.capacity - (at.get(best.table.id)!.length))) {
      best = { table, score, why };
    }
  }
  return best;
}

/**
 * The engine's plan for `moving`, with `staying` (guests who keep their table)
 * and everyone else in the room as they are. Pins the person asked for in the
 * conversation are kept where that table has room. Seats held by guests who
 * are not coming still count as taken.
 */
function engineFor(doc: Knotwork, moving: Guest[], staying: Guest[], pins: Record<string, string> = {}, emphasis?: Emphasis, engine: Engine = solve, from?: Record<string, string>, chairs?: Chairs): { result: SolveResult; asked: Set<string>; pinned: Set<string>; wishes?: Wishes; sides: Sides } | null {
  const seating = readSeating(doc);
  const seated = staying.filter((g) => g.assignedTableId !== null && seating.tables[g.assignedTableId]);
  const members = new Map([...moving, ...seated].map((g) => [g.id, g]));
  const outside = new Map<string, number>();
  for (const g of Object.values(readGuests(doc))) if (g.assignedTableId && !members.has(g.id)) outside.set(g.assignedTableId, (outside.get(g.assignedTableId) ?? 0) + 1);
  const tables = Object.values(seating.tables).map((t) => ({ ...t, capacity: Math.max(0, t.capacity - (outside.get(t.id) ?? 0)) }));

  const frozen: Record<string, string> = Object.fromEntries(seated.map((g) => [g.id, g.assignedTableId!]));
  const used = new Map<string, number>();
  for (const tableId of Object.values(frozen)) used.set(tableId, (used.get(tableId) ?? 0) + 1);
  const asked = new Set<string>();
  const pinned = new Set<string>();
  // What was asked in the conversation first, then the couple's saved pins: where a table is full, the later one is placed by judgement.
  // A saved pin that cannot be honoured is not placed by judgement: that guest stays unseated, with the reason.
  const held = new Map<string, string>();
  for (const [source, kept] of [[pins, asked], [livePins(doc), pinned]] as const) {
    for (const [guestId, tableId] of Object.entries(source).sort(([x], [y]) => (x < y ? -1 : 1))) {
      const table = tables.find((t) => t.id === tableId);
      if (!table || !members.has(guestId) || guestId in frozen) continue;
      const full = (used.get(tableId) ?? 0) >= table.capacity;
      const clash = seating.constraints.some((c) => c.kind === "apart" && c.guestIds.includes(guestId) && c.guestIds.some((other) => other !== guestId && frozen[other] === tableId));
      if (full || clash) {
        if (kept === pinned) held.set(guestId, `pinned to ${table.label}, which ${full ? "has no free seat" : "has someone they must be kept apart from"}`);
        continue;
      }
      frozen[guestId] = tableId;
      used.set(tableId, (used.get(tableId) ?? 0) + 1);
      kept.add(guestId);
    }
  }

  const input: SolveInput = {
    guests: new Map([...members].filter(([id]) => !held.has(id))),
    tables,
    constraints: seating.constraints,
    zones: Object.values(seating.zones),
    brief: emphasis ? { ...readSeatingBrief(doc), emphasis } : readSeatingBrief(doc),
    couple: couplesTables(doc),
    frozen,
    ...(from ? { from } : {}),
    seed: 1,
    groupNames: Object.fromEntries(Object.values(seating.groups).map((group) => [group.id, group.name])),
  };
  const planned = engine(input);
  if (!planned) return null;
  // A copy: a plan made elsewhere is kept and handed out again.
  const result = { ...planned, unplaced: [...planned.unplaced, ...[...held].map(([guestId, reason]) => ({ guestId, reason }))] };
  if (engine === solve) return { result, asked, pinned, sides: new Map() };
  const { sides, apart } = chairsFor(doc, input, result.assignment, members, chairs);
  const list = wishesMet(input, result.assignment).map(({ index, met }) => {
    const rule = input.brief.rules[index]!;
    const { name, to } = describeRule(doc, rule);
    return { index, met: met && !apart.has(index), words: to ? `${name}: ${to}` : name };
  });
  return { result, asked, pinned, sides, wishes: { input, list } };
}

/** Chairs for the tables where a next-to pair has landed, and the wishes no chairs could be found for. */
function chairsFor(doc: Knotwork, input: SolveInput, assignment: Record<string, string>, members: Map<string, Guest>, chairs: Chairs | undefined): { sides: Sides; apart: Set<number> } {
  const wanted = new Map<string, Array<{ index: number; pair: [string, string] }>>();
  input.brief.rules.forEach((rule, index) => {
    if (rule.kind !== "nextTo") return;
    const pair = rule.guestIds as [string, string];
    const table = assignment[pair[0]];
    if (table && assignment[pair[1]] === table) wanted.set(table, [...(wanted.get(table) ?? []), { index, pair }]);
  });
  const sides: Sides = new Map();
  const apart = new Set<number>();
  if (wanted.size === 0) return { sides, apart };
  if (!chairs) throw new Error("Seating two side by side needs to know where the chairs are.");
  const seating = readSeating(doc);
  for (const [tableId, pairs] of wanted) {
    const table = seating.tables[tableId]!;
    const stays = Object.values(readGuests(doc)).filter((g) => g.assignedTableId === tableId && !members.has(g.id));
    const present = [...stays.map((g) => g.id), ...Object.keys(assignment).filter((id) => assignment[id] === tableId && members.has(id))];
    const where = chairs(table);
    // An over-full table has guests with no chair, so it is left as it is.
    const made = present.length <= where.length ? sideBySide(where, present, table.seatMode === "seat" ? table.assignedGuestIds : [], pairs.map((p) => p.pair)) : null;
    for (const { index, pair } of pairs) if (!made?.kept.some((k) => k[0] === pair[0] && k[1] === pair[1])) apart.add(index);
    if (made?.kept.length) sides.set(tableId, made.seats);
  }
  return { sides, apart };
}

/** Whether giving those chairs would change anything, and which tables would get numbered seats for it. */
function chairChanges(doc: Knotwork, sides: Sides): { reorders: boolean; numbered: string[] } {
  const { tables } = readSeating(doc);
  const differs = ([id, seats]: [string, Array<string | null>]) => tables[id]!.seatMode !== "seat" || seats.some((guest, i) => (tables[id]!.assignedGuestIds[i] ?? null) !== guest);
  return { reorders: [...sides].some(differs), numbered: [...sides.keys()].filter((id) => tables[id]!.seatMode !== "seat").map((id) => tables[id]!.label) };
}

/** The writes, with those tables given numbered seats in that order. */
function withChairs(writes: Array<[SliceName, unknown]>, sides: Sides): Array<[SliceName, unknown]> {
  if (sides.size === 0) return writes;
  return writes.map(([slice, value]) => {
    if (slice !== "seating") return [slice, value];
    const seating = value as { tables: Record<string, object> };
    const tables = { ...seating.tables };
    for (const [id, seats] of sides) tables[id] = { ...tables[id], seatMode: "seat", assignedGuestIds: seats };
    return [slice, { ...seating, tables }];
  });
}

const numberedNote = (labels: string[]) => (labels.length ? `${labels.join(" and ")} will have numbered seats, to put them side by side.` : "");

/** Seat everyone coming who has no table, by family, group, plus-ones and the rules. Nobody seated moves. */
function seatUnseated(doc: Knotwork, pins: Record<string, string>, leave: Set<string>, emphasis?: Emphasis, engine?: Engine, chairs?: Chairs): ActionPlan | null {
  const guests = readGuests(doc);
  const seating = readSeating(doc);
  if (Object.keys(seating.tables).length === 0) return null;
  const waiting = dining(doc).filter((g) => g.assignedTableId === null && !leave.has(g.id));
  if (waiting.length === 0) return null;
  const staying = dining(doc).filter((g) => g.assignedTableId !== null);
  const found = engineFor(doc, waiting, staying, pins, emphasis, engine, undefined, chairs);
  if (!found) return null;
  const { result, asked, pinned, wishes, sides } = found;

  // Plus-ones after the guest they come with, as they are shown.
  waiting.sort((a, b) => Number(Boolean(a.plusOneOf)) - Number(Boolean(b.plusOneOf)));
  const at = roomOf(seating, guests);
  const placed: Array<{ id: string; tableId: string }> = [];
  const steps: Step[] = [];
  for (const guest of waiting) {
    const tableId = result.assignment[guest.id];
    const table = tableId ? seating.tables[tableId] : undefined;
    if (table) {
      at.get(table.id)!.push(guest.id);
      placed.push({ id: guest.id, tableId: table.id });
    }
    steps.push({
      key: guest.id,
      name: guestName(guest) || "A guest",
      guestId: guest.id,
      to: table?.label ?? null,
      why: table ? (asked.has(guest.id) ? "where you asked" : pinned.has(guest.id) ? "pinned here" : result.why[guest.id]!) : (result.unplaced.find((u) => u.guestId === guest.id)?.reason ?? "no table has a free seat"),
      table: table ? { id: table.id, seated: at.get(table.id)!.length, capacity: table.capacity } : undefined,
    });
  }

  const n = placed.length;
  return {
    id: "seat-unseated",
    kind: "write",
    ...(wishes ? { wishes } : {}),
    title: seatTitle(n, waiting.length),
    verb: n === 1 ? "Seat them" : `Seat all ${n}`,
    done: `Seated ${plural(n, "guest")}`,
    steps,
    slices: (raw) => withChairs(seatingWrites(raw, placed), sides),
    ...(sides.size ? { note: numberedNote(chairChanges(doc, sides).numbered) } : {}),
  };
}

/** Guests who must be apart sharing a table; guests who must be together, apart. */
function separateClashes(doc: Knotwork, leave: Set<string>): ActionPlan | null {
  // A copy: plans move guests as they go, and readGuests is shared by every view of this doc.
  const guests = { ...readGuests(doc) };
  const seating = readSeating(doc);
  const at = roomOf(seating, guests);
  const moves: Array<{ id: string; tableId: string }> = [];
  const steps: Step[] = [];
  // One step a guest, saying where they end up: two rules can move the same guest twice.
  const put = (step: Step) => {
    const before = steps.findIndex((s) => s.key === step.key);
    if (before >= 0 && !step.to) return;
    if (before >= 0) steps.splice(before, 1);
    steps.push(step);
  };

  for (const constraint of seating.constraints) {
    const [a, b] = constraint.guestIds.map((id) => guests[id]);
    if (!a || !b || !a.assignedTableId || !b.assignedTableId || leave.has(b.id)) continue;
    if (constraint.kind === "apart" && a.assignedTableId === b.assignedTableId) {
      const fit = bestTable(b, seating, guests, at, couplesTables(doc), b.assignedTableId);
      if (fit) {
        at.set(b.assignedTableId, at.get(b.assignedTableId)!.filter((id) => id !== b.id));
        at.get(fit.table.id)!.push(b.id);
        guests[b.id] = { ...b, assignedTableId: fit.table.id };
        moves.push({ id: b.id, tableId: fit.table.id });
      }
      put({
        key: b.id,
        name: guestName(b),
        guestId: b.id,
        to: fit?.table.label ?? null,
        why: fit ? `away from ${guestName(a)}` : "no other table has room",
        table: fit ? { id: fit.table.id, seated: at.get(fit.table.id)!.length, capacity: fit.table.capacity } : undefined,
      });
    } else if (constraint.kind === "together" && a.assignedTableId !== b.assignedTableId) {
      const table = seating.tables[a.assignedTableId];
      const full = !table || at.get(table.id)!.length >= table.capacity;
      const kept = !full && keptApart(seating, b.id, at.get(table.id)!);
      const room = !full && !kept;
      if (room) {
        at.set(b.assignedTableId, at.get(b.assignedTableId)!.filter((id) => id !== b.id));
        at.get(table.id)!.push(b.id);
        guests[b.id] = { ...b, assignedTableId: table.id };
        moves.push({ id: b.id, tableId: table.id });
      }
      put({
        key: b.id,
        name: guestName(b),
        guestId: b.id,
        to: room ? table.label : null,
        why: room
          ? `to sit with ${guestName(a)}`
          : kept
            ? `someone at ${table.label} must be kept apart from them`
            : `${table?.label ?? "Their table"} is full`,
        table: room ? { id: table.id, seated: at.get(table.id)!.length, capacity: table.capacity } : undefined,
      });
    }
  }
  if (steps.length === 0) return null;
  return {
    id: "separate-clashes",
    kind: "write",
    title: `Sort out ${plural(steps.length, "seating clash", "seating clashes")}`,
    verb: moves.length === 1 ? "Move them" : `Make ${moves.length} moves`,
    done: `Sorted ${plural(moves.length, "clash", "clashes")}`,
    steps,
    slices: (raw) => seatingWrites(raw, moves),
  };
}

/** Whether `guest` knows anyone in `people`: who they came with, someone to sit with, family or group. */
function knows(guest: Guest, people: Guest[], seating: Seating): boolean {
  const together = seating.constraints.filter((c) => c.kind === "together" && c.guestIds.includes(guest.id)).flatMap((c) => c.guestIds);
  return people.some(
    (p) =>
      p.id !== guest.id &&
      (p.id === guest.plusOneOf ||
        p.plusOneOf === guest.id ||
        together.includes(p.id) ||
        (guest.familyId !== null && p.familyId === guest.familyId) ||
        (guest.subgroupId !== null && p.subgroupId === guest.subgroupId) ||
        (guest.groupId !== null && p.groupId === guest.groupId)),
  );
}

/**
 * The couple on the guest list: each partner's guest, where exactly one guest
 * goes by their name, else null.
 */
export function coupleGuests(doc: Knotwork): Array<Guest | null> {
  const guests = Object.values(readGuests(doc));
  return doc.event.partners
    .filter((name) => name.trim())
    .map((name) => {
      const them = guests.filter((g) => [g.firstName, g.knownAs, guestName(g)].some((w) => w && fold(w) === fold(name)));
      return them.length === 1 ? them[0]! : null;
    });
}

/** Where the couple themselves sit. */
function couplesTables(doc: Knotwork): ReadonlySet<string> {
  return new Set(coupleGuests(doc).flatMap((g) => (g?.assignedTableId ? [g.assignedTableId] : [])));
}

/** Tables the couple placed people at on purpose: nobody is moved off or onto them for company. */
const chosen = (table: Table) => table.designation === "top-table" || table.designation === "kids";

/** Whether the wedding says anyone about `guest`: a family, a group, a plus-one, someone to sit with. */
function hasLinks(guest: Guest, all: Guest[], seating: Seating): boolean {
  return Boolean(
    guest.familyId || guest.groupId || guest.subgroupId || guest.plusOneOf || all.some((g) => g.plusOneOf === guest.id) || seating.constraints.some((c) => c.kind === "together" && c.guestIds.includes(guest.id)),
  );
}

/**
 * Guests coming who know nobody at their table. Only those the wedding says
 * someone about (a family, a group, a plus-one): of anyone else, it cannot tell.
 */
export function aloneAtTables(doc: Knotwork): Guest[] {
  const guests = readGuests(doc);
  const seating = readSeating(doc);
  const all = Object.values(guests);
  const at = roomOf(seating, guests);
  // Sat with the couple is sat where the couple wanted them.
  const theirs = couplesTables(doc);
  return all.filter((guest) => {
    const table = guest.assignedTableId ? seating.tables[guest.assignedTableId] : undefined;
    if (!table || chosen(table) || theirs.has(table.id) || !isComing(guest)) return false;
    const there = at.get(table.id)!.map((id) => guests[id]!).filter(isComing);
    return hasLinks(guest, all, seating) && !knows(guest, there, seating);
  });
}

/**
 * A table where `guest` has people but no room, and someone there to swap places with: coming, no links to anyone,
 * not one to leave, and kept apart from nobody at the table they would go to.
 */
function swapPartner(guest: Guest, from: string, open: Seating, guests: Record<string, Guest>, at: Map<string, string[]>, seating: Seating, leave: Set<string>): [Guest, Table] | null {
  const all = Object.values(guests);
  const apart = (a: Guest, ids: string[]) => seating.constraints.some((c) => c.kind === "apart" && c.guestIds.includes(a.id) && c.guestIds.some((o) => o !== a.id && ids.includes(o)));
  const tables = Object.values(open.tables)
    .filter((t) => t.id !== from)
    .map((t) => ({ t, kin: at.get(t.id)!.map((id) => guests[id]!).filter((p) => isComing(p) && knows(guest, [p], seating)).length }))
    .filter((x) => x.kin > 0)
    .sort((a, b) => b.kin - a.kin || (a.t.id < b.t.id ? -1 : 1));
  for (const { t } of tables) {
    for (const id of at.get(t.id)!) {
      const other = guests[id]!;
      const free = isComing(other) && !leave.has(id) && !hasLinks(other, all, seating);
      if (free && !apart(guest, at.get(t.id)!.filter((o) => o !== id)) && !apart(other, at.get(from)!.filter((o) => o !== guest.id))) return [other, t];
    }
  }
  return null;
}

/** Everyone who knows nobody at their table, to a table with their own people. */
function keepCompany(doc: Knotwork, leave: Set<string>): ActionPlan | null {
  // A swap partner is moved once: after that they are left alone, so each guest has one step and one place.
  const spent = new Set(leave);
  const lonely = aloneAtTables(doc).filter((guest) => !leave.has(guest.id));
  if (lonely.length === 0) return null;
  // A copy: plans move guests as they go, and readGuests is shared by every view of this doc.
  const guests = { ...readGuests(doc) };
  const seating = readSeating(doc);
  const theirs = couplesTables(doc);
  // Only ordinary tables to go to: nobody is moved onto the top table, the children's or the couple's for company.
  const open = { ...seating, tables: Object.fromEntries(Object.entries(seating.tables).filter(([id, table]) => !chosen(table) && !theirs.has(id))) };
  const at = roomOf(seating, guests);
  const people = (tableId: string) => at.get(tableId)!.map((id) => guests[id]!).filter(isComing);
  const moves: Array<{ id: string; tableId: string }> = [];
  const steps: Step[] = [];
  for (const guest of lonely) {
    const from = guest.assignedTableId!;
    // Someone moved before them may have joined them.
    if (knows(guest, people(from), seating)) continue;
    const fit = bestTable(guest, open, guests, at, theirs, from);
    const good = fit !== null && knows(guest, people(fit.table.id), seating);
    // No room where their people are: swap places with someone there who has no links, so no one is left out.
    const swap = good ? null : swapPartner(guest, from, open, guests, at, seating, spent);
    if (swap) {
      const [other, there] = swap;
      spent.add(other.id);
      at.set(from, [...at.get(from)!.filter((id) => id !== guest.id), other.id]);
      at.set(there.id, [...at.get(there.id)!.filter((id) => id !== other.id), guest.id]);
      guests[guest.id] = { ...guest, assignedTableId: there.id };
      guests[other.id] = { ...other, assignedTableId: from };
      moves.push({ id: guest.id, tableId: there.id }, { id: other.id, tableId: from });
      const label = (id: string) => seating.tables[id]!.label;
      steps.push(
        { key: guest.id, name: guestName(guest), guestId: guest.id, to: there.label, why: `swaps with ${guestName(other)}, to sit with their people`, table: { id: there.id, seated: at.get(there.id)!.length, capacity: there.capacity } },
        { key: other.id, name: guestName(other), guestId: other.id, to: label(from), why: `swaps with ${guestName(guest)}, who has people at ${there.label}`, table: { id: from, seated: at.get(from)!.length, capacity: seating.tables[from]!.capacity } },
      );
      continue;
    }
    if (good) {
      at.set(from, at.get(from)!.filter((id) => id !== guest.id));
      at.get(fit.table.id)!.push(guest.id);
      guests[guest.id] = { ...guest, assignedTableId: fit.table.id };
      moves.push({ id: guest.id, tableId: fit.table.id });
    }
    steps.push({
      key: guest.id,
      name: guestName(guest),
      guestId: guest.id,
      to: good ? fit.table.label : null,
      why: good ? fit.why : `knows nobody at ${seating.tables[from]?.label ?? "their table"}, and no table with their people has room`,
      table: good ? { id: fit.table.id, seated: at.get(fit.table.id)!.length, capacity: fit.table.capacity } : undefined,
    });
  }
  if (steps.length === 0) return null;
  return {
    id: "keep-company",
    kind: "write",
    title: `Sit ${plural(steps.length, "guest")} with people they know`,
    verb: moves.length === 1 ? "Move them" : `Make ${moves.length} moves`,
    done: `Moved ${plural(moves.length, "guest")} to their people`,
    steps,
    slices: (raw) => seatingWrites(raw, moves),
  };
}

/**
 * Everyone coming seated again from an empty room, a reason for each. Tables
 * the couple chose people for (theirs, the top table, the children's) keep who
 * is at them, as do guests the person leaves out. Families and groups go in
 * together, so the first of each picks a table with room and the rest follow;
 * plus-ones straight after the guest they come with.
 */
/** With the new engine, people stay where they are unless moving them makes the plan better, or they ask to start `fresh`. */
function reseatAll(doc: Knotwork, leave: Set<string>, emphasis?: Emphasis, engine?: Engine, fresh = false, chairs?: Chairs): ActionPlan | null {
  const all = readGuests(doc);
  const seating = readSeating(doc);
  if (Object.keys(seating.tables).length === 0) return null;
  const theirs = couplesTables(doc);
  const stays = (g: Guest) => {
    const table = g.assignedTableId ? seating.tables[g.assignedTableId] : undefined;
    return leave.has(g.id) || (table !== undefined && (chosen(table) || theirs.has(table.id)));
  };
  const moving = dining(doc).filter((g) => !stays(g));
  if (moving.length < 2) return null;

  const staying = dining(doc).filter(stays);
  const now = (g: Guest) => (g.assignedTableId && seating.tables[g.assignedTableId] ? g.assignedTableId : null);
  const gentle = engine !== undefined && !fresh;
  const from = gentle ? Object.fromEntries(moving.flatMap((g) => (now(g) ? [[g.id, now(g)!]] : []))) : undefined;
  const found = engineFor(doc, moving, staying, {}, emphasis, engine, from, chairs);
  if (!found) return null;
  const { result, pinned, wishes, sides } = found;
  // An empty room but for who stays: a copy, as readGuests is shared by every view of this doc.
  const guests: Record<string, Guest> = { ...all };
  for (const g of moving) guests[g.id] = { ...g, assignedTableId: null };
  const at = roomOf(seating, guests);

  const cluster = (g: Guest) => `${g.groupId ?? "~"}|${g.familyId ?? "~"}|${g.subgroupId ?? "~"}`;
  // A plain compare, so "~" (no group) sorts after every group.
  const hosts = moving
    .filter((g) => !g.plusOneOf || !moving.some((h) => h.id === g.plusOneOf))
    .sort((a, b) => (cluster(a) < cluster(b) ? -1 : cluster(a) > cluster(b) ? 1 : 0));
  const order = hosts.flatMap((host) => [host, ...moving.filter((g) => g.plusOneOf === host.id)]);

  const placed: Array<{ id: string; tableId: string }> = [];
  const steps: Step[] = [];
  for (const guest of order) {
    const table = result.assignment[guest.id] ? seating.tables[result.assignment[guest.id]!] : undefined;
    if (table) {
      at.get(table.id)!.push(guest.id);
      placed.push({ id: guest.id, tableId: table.id });
    }
    const why = result.why[guest.id];
    steps.push({
      key: guest.id,
      name: guestName(guest) || "A guest",
      guestId: guest.id,
      to: table?.label ?? null,
      why: table ? (pinned.has(guest.id) ? "pinned here" : table.id === all[guest.id]!.assignedTableId ? `stays, ${why}` : why!) : "no table has a free seat",
      table: table ? { id: table.id, seated: at.get(table.id)!.length, capacity: table.capacity } : undefined,
    });
  }
  // Never worse than now: anyone seated left without a seat, or nobody moving, is no plan.
  const then = (g: Guest) => placed.find((p) => p.id === g.id)?.tableId ?? null;
  const worse = moving.some((g) => now(g) && !then(g));
  const changed = moving.filter((g) => now(g) !== then(g));
  if (gentle) return gentlePlan(doc, { sides, wishes, moving, placed, worse, changed, steps, stayed: staying.length + moving.length - changed.length, now });
  if (worse || changed.length === 0) return null;
  return {
    id: "reseat-all",
    kind: "write",
    ...(wishes ? { wishes } : {}),
    title: reseatTitle(moving.length),
    verb: `Re-seat ${placed.length}`,
    done: `Re-seated ${plural(placed.length, "guest")}`,
    steps,
    // Everyone up first, then down where they go: no table is ever over for a moment.
    slices: (raw) => withSnapshot(doc, raw, withChairs(seatingWrites(raw, [...moving.map((g) => ({ id: g.id, tableId: null })), ...placed]), sides)),
    ...(sides.size ? { note: numberedNote(chairChanges(doc, sides).numbered) } : {}),
  };
}

/** Take everyone off their table, keeping a snapshot to restore. Tables, groups and rules stay. */
function clearSeating(doc: Knotwork, leave: Set<string>): ActionPlan | null {
  const seating = readSeating(doc);
  const seated = Object.values(readGuests(doc)).filter((g) => g.assignedTableId !== null && !leave.has(g.id));
  if (seated.length === 0) return null;
  return {
    id: "clear-seating",
    kind: "write",
    title: `Take ${plural(seated.length, "guest")} off their tables`,
    verb: `Unseat ${seated.length}`,
    done: `Unseated ${plural(seated.length, "guest")}`,
    steps: seated.map((g) => ({ key: g.id, name: guestName(g) || "A guest", to: "no table", why: `was at ${seating.tables[g.assignedTableId!]?.label ?? "a table"}` })),
    slices: (raw) => withSnapshot(doc, raw, seatingWrites(raw, seated.map((g) => ({ id: g.id, tableId: null }))), "Before Charis unseated everyone"),
  };
}

/** The writes with a snapshot of the plan as it was added to Seating's own list, which keeps the newest ten. */
function withSnapshot(doc: Knotwork, raw: Record<string, unknown>, writes: Array<[SliceName, unknown]>, name = "Before Charis re-seated"): Array<[SliceName, unknown]> {
  const { snapshots: _own, ...state } = planFrom(raw, doc.event);
  const before = (raw["seating"] as { snapshots?: unknown[] } | undefined)?.snapshots;
  const snapshot = { id: makeId("snap"), name, savedAt: new Date().toISOString(), state };
  return writes.map(([slice, value]) => (slice === "seating" ? [slice, { ...(value as object), snapshots: [snapshot, ...(Array.isArray(before) ? before : [])].slice(0, 10) }] : [slice, value]));
}

/** The re-seating that moves as few as it can: only those who change are listed, and having nothing to do is said. */
function gentlePlan(
  doc: Knotwork,
  made: { sides: Sides; wishes: Wishes | undefined; moving: Guest[]; placed: Array<{ id: string; tableId: string }>; worse: boolean; changed: Guest[]; steps: Step[]; stayed: number; now: (g: Guest) => string | null },
): ActionPlan {
  const changed = made.worse ? [] : made.changed;
  const seated = changed.filter((g) => !made.now(g)).length;
  const moved = changed.length - seated;
  const said = [moved ? `move ${plural(moved, "guest")}` : "", seated ? `seat ${moved ? seated : plural(seated, "guest")}` : ""].filter(Boolean).join(", ");
  const sides: Sides = made.worse ? new Map() : made.sides;
  const { reorders, numbered } = chairChanges(doc, sides);
  const title = made.worse ? "I can’t better this without taking someone’s seat away" : said ? said.charAt(0).toUpperCase() + said.slice(1) : reorders ? "Seat them side by side" : "Nobody needs to move";
  const ids = new Set(changed.map((g) => g.id));
  return {
    id: "reseat-all",
    kind: "write",
    ...(made.wishes && !made.worse ? { wishes: made.wishes } : {}),
    title,
    reorders,
    verb: said || reorders ? title : "Nothing to change",
    done: `Re-seated ${plural(changed.length, "guest")}`,
    note: changed.length || reorders ? [`${plural(made.stayed, "guest stays at their table", "guests stay at their tables")}.`, numberedNote(numbered), "Your seating as it is now is saved first."].filter(Boolean).join(" ") : "Your seating stays as it is.",
    steps: made.steps.filter((step) => ids.has(step.guestId!)),
    slices: (raw) => withSnapshot(doc, raw, withChairs(seatingWrites(raw, [...made.moving.map((g) => ({ id: g.id, tableId: null })), ...made.placed]), sides)),
  };
}

/** Whether anyone in `seated` must be kept apart from `guestId`. */
function keptApart(seating: Seating, guestId: string, seated: string[]): boolean {
  return seating.constraints.some(
    (c) => c.kind === "apart" && c.guestIds.includes(guestId) && c.guestIds.some((id) => id !== guestId && seated.includes(id)),
  );
}

function seatingWrites(raw: Record<string, unknown>, moves: Array<{ id: string; tableId: string | null }>): Array<[SliceName, unknown]> {
  const record = (value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});
  let slices: GuestSlices = { guests: record(raw["guests"]), seating: record(raw["seating"]) };
  for (const move of moves) slices = seatGuests(slices, [move.id], move.tableId);
  return [
    ["guests", slices.guests],
    ["seating", slices.seating],
  ];
}

// ── Crew ─────────────────────────────────────────────────────────────────────

/** Jobs on the day with nobody on them, to whoever has least to do then. */
function crewJobs(doc: Knotwork, leave: Set<string>): ActionPlan | null {
  const crew = readCrew(doc);
  const guests = readGuests(doc);
  const blocks = new Map(readTimeline(doc).blocks.map((block) => [block.id, block.label]));
  const open = crew.jobs.filter((job) => job.blockId !== null && job.personIds.length === 0 && !leave.has(job.id));
  if (open.length === 0 || crew.people.length === 0) return null;

  // Blocks can overlap, so busy is by time, not by block: strictly, as the timeline's own conflict check.
  const spans = new Map(resolvedDay(doc).map((block) => [block.id, block]));
  const sameTime = (x: string, y: string) => {
    const a = spans.get(x);
    const b = spans.get(y);
    return x === y || (!!a && !!b && a.startMin < b.endMin && b.startMin < a.endMin);
  };
  const load = new Map(crew.people.map((person) => [person.id, 0]));
  const busy = new Map(crew.people.map((person) => [person.id, new Set<string>()]));
  for (const job of crew.jobs) {
    for (const id of job.personIds) {
      load.set(id, (load.get(id) ?? 0) + 1);
      if (job.blockId) busy.get(id)?.add(job.blockId);
    }
  }

  let next = crew;
  const steps: Step[] = [];
  for (const job of open) {
    const free = crew.people.filter((person) => ![...busy.get(person.id)!].some((id) => sameTime(id, job.blockId!)));
    const pick = free.sort(
      (a, b) =>
        Number(b.teamId !== null && b.teamId === job.teamId) - Number(a.teamId !== null && a.teamId === job.teamId) ||
        load.get(a.id)! - load.get(b.id)!,
    )[0];
    const when = blocks.get(job.blockId!) ?? "that part of the day";
    if (pick) {
      load.set(pick.id, load.get(pick.id)! + 1);
      busy.get(pick.id)!.add(job.blockId!);
      next = patchJob(next, job.id, { personIds: [pick.id] });
    }
    steps.push({
      key: job.id,
      name: job.label,
      to: pick ? personName(pick, guests) : null,
      why: pick
        ? pick.teamId !== null && pick.teamId === job.teamId
          ? "on the team for it"
          : `free during ${when}, ${plural(load.get(pick.id)! - 1, "other job")}`
        : `everyone is busy during ${when}`,
    });
  }
  const n = steps.filter((step) => step.to).length;
  return {
    id: "crew-jobs",
    kind: "write",
    title: `Put people on ${plural(open.length, "job")} with nobody`,
    verb: n === 1 ? "Assign them" : `Assign all ${n}`,
    done: `Crewed ${plural(n, "job")}`,
    steps,
    slices: () => [["crew", next]],
  };
}

// ── Checklist ────────────────────────────────────────────────────────────────

const MAX_TASKS = 12;

/** Tasks Charis drafted, each with the date to do it by, for the Checklist. Ones it already has are left out. */
function addTasks(doc: Knotwork, drafted: Array<[string, string]>, leave: Set<string>): ActionPlan | null {
  const crew = readCrew(doc);
  const have = new Set(crew.jobs.map((job) => job.label.trim().toLowerCase()));
  const tasks: Array<[string, string]> = [];
  for (const [written, due] of drafted) {
    const label = written.trim().slice(0, 120);
    if (!label || have.has(label.toLowerCase()) || leave.has(label)) continue;
    have.add(label.toLowerCase());
    tasks.push([label, realDate(due.trim()) ? due.trim() : ""]);
  }
  if (tasks.length === 0) return null;
  const kept = tasks.slice(0, MAX_TASKS);
  const next = kept.reduce((sofar, [label, due]) => addTask(sofar, label, due), crew);
  return {
    id: "add-tasks",
    kind: "write",
    title: `Add ${plural(kept.length, "task")} to your checklist`,
    verb: kept.length === 1 ? "Add it" : `Add all ${kept.length}`,
    done: `Added ${plural(kept.length, "task")} to the checklist`,
    steps: kept.map(([label, due]) => ({ key: label, name: label, to: "Checklist", why: due ? `by ${longDate(due)}` : "no date yet" })),
    slices: () => [["crew", next]],
    reach: kept.some(([, due]) => due) ? [calendar(kept.filter(([, due]) => due).map(([label, due]) => ({ title: label, date: due })), "wedding-tasks.ics")] : undefined,
  };
}

const isOpenTask = (job: Job) => isTask(job) && job.status !== "done";

/** Tasks the couple say are done, ticked off on the Checklist. Only open tasks that are there, matched by their words. */
function tickTasks(doc: Knotwork, named: Array<[string, string]>, leave: Set<string>): ActionPlan | null {
  const crew = readCrew(doc);
  const wanted = new Set(named.map(([label]) => fold(label.trim())));
  const tasks = crew.jobs.filter((job) => isOpenTask(job) && wanted.has(fold(job.label.trim())) && !leave.has(job.id));
  if (tasks.length === 0) return null;
  const next = tasks.reduce((sofar, task) => patchJob(sofar, task.id, { status: "done" }), crew);
  return {
    id: "tick-tasks",
    kind: "write",
    title: `Tick off ${plural(tasks.length, "task")}`,
    verb: tasks.length === 1 ? "Tick it off" : `Tick off all ${tasks.length}`,
    done: `Ticked off ${plural(tasks.length, "task")}`,
    steps: tasks.map((task) => ({ key: task.id, name: task.label, to: "Done", why: task.dueOn ? `was due ${longDate(task.dueOn)}` : "on your checklist" })),
    slices: () => [["crew", next]],
  };
}

// ── Lists to copy ────────────────────────────────────────────────────────────

/** Every dietary need, by table, in the guests' own words, for the caterer. */
function catererList(doc: Knotwork, leave: Set<string>): ActionPlan | null {
  const guests = Object.values(readGuests(doc)).filter((g) => isComing(g) && g.dietary && !leave.has(g.id));
  if (guests.length === 0) return null;
  const tables = readSeating(doc).tables;
  const where = (g: Guest) => (g.assignedTableId ? (tables[g.assignedTableId]?.label ?? "No table") : "No table");
  guests.sort((a, b) => where(a).localeCompare(where(b), "en", { numeric: true }));
  const lines = guests.map((g) => `${where(g)}: ${guestName(g)} — ${dietaryNeeds(g).map(dietaryLabel).join(", ")}${g.dietaryRaw ? ` (${g.dietaryRaw})` : ""}`);
  return {
    id: "caterer-list",
    kind: "copy",
    title: `Copy the dietary needs of ${plural(guests.length, "guest")} for the caterer`,
    verb: "Copy the list",
    done: "Copied for the caterer",
    steps: guests.map((g) => ({ key: g.id, name: guestName(g), to: where(g), why: dietaryNeeds(g).map(dietaryLabel).join(", ") })),
    text: `Dietary requirements (${guests.length})\n\n${lines.join("\n")}`,
  };
}

/** Who has not replied, a household at a time, with its email where one is known and its reply link. */
function chaseList(doc: Knotwork, { draft, replyLink, heard = new Set() }: Steer, leave: Set<string>): ActionPlan | null {
  const pending = waitingGuests(Object.values(readGuests(doc)), heard);
  const rows = households(pending)
    .map((members) => ({
      // The household, not whoever in it is written to: leaving it out holds when one of them answers.
      key: members[0]!.familyId ?? members[0]!.id,
      url: replyLink?.(members),
      // The one with an email is who it goes to.
      lead: members.find((g) => g.email) ?? members[0]!,
      name: listOf(members.map(guestName)),
      hello: listOf(members.map((g) => g.knownAs || g.firstName || guestName(g))),
    }))
    .filter((row) => !leave.has(row.key));
  if (rows.length === 0) return null;

  // Charis's message, with each household's own names and link put in here, on this device.
  if (draft?.includes("{name}")) {
    const couple = signature(doc);
    const letter = (row: (typeof rows)[number]) => {
      const words = draft.replaceAll("{name}", row.hello).replaceAll("{couple}", couple).trim();
      return row.url ? `${words}\n\n${row.url}` : words;
    };
    return {
      id: "chase-list",
      kind: "copy",
      title: `Send ${plural(rows.length, "warm nudge")} to those yet to reply`,
      verb: "Copy every message",
      done: "Copied every message",
      steps: rows.map((row) => ({
        key: row.key,
        name: row.name,
        to: null,
        why: `${row.lead.email ? "written to them by name" : "no email: text it, choosing them in your phone"}${row.url ? ", with their reply link" : ""}`,
        reach: message({ email: row.lead.email }, "Will you be with us?", letter(row)),
        outgoing: { to: { kind: "guest", id: row.lead.id }, subject: "Will you be with us?", body: letter(row) },
      })),
      text: rows.map((row) => `To ${row.name}${row.lead.email ? ` <${row.lead.email}>` : ""}\n\n${letter(row)}`).join("\n\n---\n\n"),
    };
  }

  return {
    id: "chase-list",
    kind: "copy",
    title: `Copy the ${plural(rows.length, "household")} still to reply`,
    verb: "Copy the list",
    done: "Copied the chase list",
    steps: rows.map((row) => ({ key: row.key, name: row.name, to: null, why: row.lead.email ? "has an email" : "no email on file" })),
    text: rows.map((row) => (row.lead.email ? `${row.name} <${row.lead.email}>` : row.name)).join("\n"),
  };
}

const listOf = (names: string[]) => new Intl.ListFormat("en-GB").format(names);
