import type { ActionId } from "./actions";
import type { AssistantContext } from "./context";

/**
 * How far one person lets Charis into their planning, on this device.
 *
 * Each person's own, not the wedding's: one partner can keep her to chat while
 * the other lets her do everything. Kept in this browser, never sent.
 */
export type Level = "off" | "chat" | "nudges" | "full";

export const LEVELS: Array<{ id: Level; title: string; says: string }> = [
  { id: "off", title: "Off", says: "Charis is hidden. Nothing is sent to her." },
  { id: "chat", title: "Chat only", says: "She answers when you ask. She never offers to change anything." },
  { id: "nudges", title: "Nudges", says: "She also points out what needs doing, and offers to do it. Nothing changes until you press Apply." },
  { id: "full", title: "Full", says: "She also writes messages for you to send: texts, emails, lists for suppliers. You still press Send." },
];

export const AREAS = [
  { id: "guests", title: "Guests", reads: "who is coming, sides, dietary categories, plus-ones" },
  { id: "seating", title: "Seating", reads: "tables, who sits where, who to keep together or apart, how tables are laid" },
  { id: "money", title: "Money", reads: "budget, what is agreed and paid, what falls due" },
  { id: "checklist", title: "Checklist", reads: "tasks and their dates" },
  { id: "day", title: "The day", reads: "the timeline, its places and who does each job" },
  { id: "website", title: "Website", reads: "your website's design and words, and the parts of the day guests are shown" },
  { id: "style", title: "Our style", reads: "your colours, lettering and layout; changing it is only ever styles for you to try" },
] as const;
export type Area = (typeof AREAS)[number]["id"];

export interface Allow {
  level: Level;
  /** What she is shown, per area. */
  reads: Record<Area, boolean>;
  /** What she may offer to change, per area. */
  changes: Record<Area, boolean>;
  /** Whether she keeps what you ask her to remember, and is shown it. */
  remember: boolean;
}

const every = (on: boolean) => Object.fromEntries(AREAS.map((area) => [area.id, on])) as Record<Area, boolean>;

export const DEFAULT_ALLOW: Allow = { level: "full", reads: every(true), changes: every(true), remember: true };

/** What each of her actions touches. "outward" is a message for someone else, written for you to send. */
const ACTION_AREA: Record<ActionId, Area | "outward"> = {
  "seat-unseated": "seating",
  "separate-clashes": "seating",
  "keep-company": "seating",
  "reseat-all": "seating",
  "clear-seating": "seating",
  "crew-jobs": "day",
  "add-tasks": "checklist",
  "tick-tasks": "checklist",
  "caterer-list": "outward",
  "chase-list": "outward",
  "supplier-desk": "outward",
  "crew-texts": "outward",
  "planning-date": "outward",
  "add-moments": "day",
  "add-jobs": "day",
  "save-brief": "seating",
  "fill-bar": "money",
  "seed-boxes": "day",
  "read-quote": "money",
  "edit-site": "website",
  "lay-tables": "seating",
};

/** Whether she may offer this action at all. */
export function mayDo(allow: Allow, id: ActionId): boolean {
  const area = ACTION_AREA[id];
  if (area === "outward") return allow.level === "full";
  return mayChange(allow, area);
}

export const mayChange = (allow: Allow, area: Area): boolean => (allow.level === "nudges" || allow.level === "full") && allow.changes[area] && allow.reads[area];

/**
 * The wedding as she may see it: areas turned off are sent empty, and named in
 * `hidden` so she says they are off rather than that there is nothing there.
 */
export function within(wedding: AssistantContext["wedding"], allow: Allow): AssistantContext["wedding"] & { hidden: Area[] } {
  const { reads } = allow;
  const hidden = AREAS.map((area) => area.id).filter((id) => !reads[id]);
  const linked = reads.day && reads.seating && reads.guests;
  const unlinked = <T extends { links?: string }>(entry: T): T => (linked ? entry : { ...entry, links: undefined });
  return {
    ...wedding,
    hidden,
    guests: {
      ...wedding.guests,
      // Table and group are seating's, the rest of a row the guest list's.
      rows: reads.guests ? (reads.seating ? wedding.guests.rows : wedding.guests.rows.map(([code, rsvp, dietary, side, , , plusOneOf]) => [code, rsvp, dietary, side, null, null, plusOneOf, null, null])) : [],
    },
    alone: reads.guests && reads.seating ? wedding.alone : [],
    tables: reads.seating ? wedding.tables : [],
    laid: reads.seating ? wedding.laid : null,
    constraints: reads.seating ? wedding.constraints : [],
    plan: reads.guests && reads.seating ? wedding.plan : { tables: [], split: [], unplaced: [], zones: [] },
    money: reads.money ? wedding.money : { budget: null, committed: 0, paid: 0, stillToPay: 0, left: null, drinksEstimate: null, toPay: [], suppliers: [] },
    checklist: reads.checklist
      ? { ...wedding.checklist, overdue: wedding.checklist.overdue.map(unlinked), comingUp: wedding.checklist.comingUp.map(unlinked), later: wedding.checklist.later.map(unlinked), undated: wedding.checklist.undated.map(unlinked) }
      : { overdue: [], comingUp: [], later: [], undated: [], done: 0 },
    // A job's links can name a table, a chair, a guest or a part of the day, so they need all three.
    day: reads.day ? wedding.day.map((part) => ({ ...part, jobs: part.jobs.map(unlinked) })) : [],
    photos: reads.day && reads.guests ? wedding.photos : [],
    helpers: reads.day ? wedding.helpers : [],
    boxes: reads.day ? wedding.boxes : [],
    site: reads.website ? { ...wedding.site, mayChange: mayDo(allow, "edit-site"), day: reads.day ? wedding.site.day : [] } : { look: "", sections: [], day: [], mayChange: false },
    style: { now: reads.style ? wedding.style.now : null, mayChange: mayChange(allow, "style") },
    ceremony: reads.day ? wedding.ceremony : [],
    // shortcut: what is left to do carries no area, so any area off sends none of it; tag each item if a partial list is wanted.
    // Nothing in it comes from the website or the style.
    todo: hidden.some((area) => area !== "website" && area !== "style") ? [] : wedding.todo,
    actions: wedding.actions.filter((action) => mayDo(allow, action.id)),
    notes: allow.remember ? wedding.notes : [],
  };
}
