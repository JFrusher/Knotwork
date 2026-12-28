import type { Knotwork } from "@jfrusher/knotwork";
import { toCsv } from "@/lib/data/csv";
import { dietaryText, type DietaryKey, dietaryNeeds } from "@/lib/model/dietary";
import { sideLabel } from "@/lib/model/partners";
import { guestName, readGuests, readSeating } from "@/lib/model/slices";
import { householdAddress } from "./households";
import { readEvents, readQuestions } from "@/lib/rsvp/settings";
import type { Guest, RsvpStatus, Side } from "@/lib/model/types";

/** One guest as the Guests page shows them: the facts, joined to the room. */
export interface GuestRow {
  guest: Guest;
  name: string;
  /** The table's label, or "" for nobody's table yet. */
  table: string;
  /** What they said about food, in their words. */
  dietary: string;
  /** "Guest of Ada Byron", "Brings Alan Turing", or "". */
  plusOne: string;
  /** "Uni friends", or "Uni friends · Flatmates" with a subgroup, or "" for none. */
  group: string;
  /** Their family's name, or "" for none. */
  family: string;
  /** Answered through an RSVP link, not set by the couple. */
  online: boolean;
}

export function guestRows(doc: Knotwork): GuestRow[] {
  const guests = readGuests(doc);
  const { tables, groups, subgroups, families } = readSeating(doc);
  const brings = new Map<string, string[]>();
  for (const guest of Object.values(guests)) {
    if (guest.plusOneOf && guests[guest.plusOneOf]) {
      brings.set(guest.plusOneOf, [...(brings.get(guest.plusOneOf) ?? []), guestName(guest)]);
    }
  }
  return Object.values(guests).map((guest) => {
    const host = guest.plusOneOf ? guests[guest.plusOneOf] : undefined;
    const guestsOf = brings.get(guest.id);
    return {
      guest,
      name: guestName(guest),
      table: guest.assignedTableId ? (tables[guest.assignedTableId]?.label ?? "") : "",
      dietary: dietaryText(guest),
      plusOne: host ? `Guest of ${guestName(host)}` : guestsOf ? `Brings ${guestsOf.join(", ")}` : "",
      group: [guest.groupId && groups[guest.groupId]?.name, guest.subgroupId && subgroups[guest.subgroupId]?.name].filter(Boolean).join(" · "),
      family: guest.familyId ? (families[guest.familyId]?.name ?? "") : "",
      online: guest.rsvpAt !== undefined,
    };
  });
}

/**
 * Every guest, one to a row, for a spreadsheet, with everything `planImport`
 * reads so a list edited there comes back whole. Each of the
 * couple's events adds a column of replies, and each question a column of
 * answers, so a wedding without either gets the plain sheet.
 */
export function guestsCsv(rows: GuestRow[], doc: Knotwork): string {
  const events = readEvents(doc);
  const questions = readQuestions(doc);
  const everyone = readGuests(doc);
  return toCsv(
    ["Name", "Known as", "Email", "Address", "Reply", "Side", "Table", "Diet", "Main course", "Plus-one", "Group", "Household", "Tags", "Notes", ...events.map((e) => e.name), ...questions.map((q) => q.text)],
    rows.map((row) => [
      row.name,
      row.guest.knownAs,
      row.guest.email,
      householdAddress(row.guest, everyone),
      row.guest.rsvpStatus,
      sideLabel(row.guest.side, doc.event),
      row.table,
      row.dietary,
      row.guest.entree,
      row.plusOne,
      row.group,
      row.family,
      row.guest.tags.join("; "),
      row.guest.notes,
      ...events.map((e) => row.guest.rsvpEvents?.[e.id] ?? ""),
      ...questions.map((q) => [row.guest.rsvpAnswers?.[q.id] ?? ""].flat().join("; ")),
    ]),
  );
}

export interface ListFilter {
  /** Matched against name, table, dietary words and tags. */
  text: string;
  reply: RsvpStatus | "all";
  side: Side | "all";
  /** A table's id, "none" for nobody's table yet, or "all". */
  table: string;
  /** A requirement, "any" for anyone with one, or "all". */
  dietary: DietaryKey | "any" | "all";
  /** The id of a group, subgroup or household, "none" for guests in none of them, or "all". */
  group: string;
}

export const NO_FILTER: ListFilter = { text: "", reply: "all", side: "all", table: "all", dietary: "all", group: "all" };

export type SortKey = "name" | "reply" | "side" | "dietary" | "table" | "group" | "household";

export interface ListSort {
  key: SortKey;
  direction: "ascending" | "descending";
}

const compare = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });

/** Replies in the order they need attention: not yet, then yes, then no. */
const REPLY_ORDER: Record<RsvpStatus, number> = { pending: 0, confirmed: 1, declined: 2 };

function matches(row: GuestRow, filter: ListFilter): boolean {
  const { guest } = row;
  if (filter.reply !== "all" && guest.rsvpStatus !== filter.reply) return false;
  if (filter.side !== "all" && guest.side !== filter.side) return false;
  if (filter.table === "none" && guest.assignedTableId !== null) return false;
  if (filter.table !== "all" && filter.table !== "none" && guest.assignedTableId !== filter.table) return false;
  if (filter.group === "none" && (row.group !== "" || row.family !== "")) return false;
  if (filter.group !== "all" && filter.group !== "none" && ![guest.groupId, guest.subgroupId, guest.familyId].includes(filter.group)) return false;
  if (filter.dietary === "any" && guest.dietary === "") return false;
  if (filter.dietary !== "all" && filter.dietary !== "any" && !dietaryNeeds(guest).includes(filter.dietary)) return false;
  const text = filter.text.trim().toLowerCase();
  if (text === "") return true;
  return [row.name, row.table, row.dietary, row.group, row.family, ...guest.tags].some((field) => field.toLowerCase().includes(text));
}

function byKey(key: SortKey): (a: GuestRow, b: GuestRow) => number {
  switch (key) {
    case "name":
      return (a, b) => compare(a.name, b.name);
    case "reply":
      return (a, b) => REPLY_ORDER[a.guest.rsvpStatus] - REPLY_ORDER[b.guest.rsvpStatus];
    case "side":
      return (a, b) => compare(a.guest.side, b.guest.side);
    case "dietary":
      return (a, b) => compare(a.dietary, b.dietary);
    case "table":
      return (a, b) => compare(a.table, b.table);
    case "household":
      return (a, b) => compare(a.family, b.family);
    case "group":
      return (a, b) => compare(a.group, b.group) || compare(a.family, b.family);
  }
}

/**
 * The rows the filter lets through, in the order asked for. Blanks — no table,
 * no requirement, no side — go last whichever way round, because the ones with
 * an answer are what a sort is for; ties fall back to the name.
 */
export function shownRows(rows: readonly GuestRow[], filter: ListFilter, sort: ListSort): GuestRow[] {
  const sign = sort.direction === "ascending" ? 1 : -1;
  const primary = byKey(sort.key);
  const blank = (row: GuestRow) =>
    sort.key === "table" ? row.table === "" : sort.key === "dietary" ? row.dietary === "" : sort.key === "side" ? row.guest.side === "" : sort.key === "group" ? row.group === "" : sort.key === "household" ? row.family === "" : false;
  return rows
    .filter((row) => matches(row, filter))
    .sort((a, b) => {
      const blanks = Number(blank(a)) - Number(blank(b));
      if (blanks !== 0) return blanks;
      return sign * primary(a, b) || compare(a.name, b.name);
    });
}

/** What the list can be gathered under. */
export type GatherBy = "family" | "group";

/** Rows under one heading: a family, or a group or subgroup. `id` is "" for guests in none. */
export interface Gathered {
  id: string;
  name: string;
  rows: GuestRow[];
  /** Out of `asked`, as `replyProgress` counts: a plus-one answers through their host. */
  replied: number;
  asked: number;
}

/** The rows under their families, or their groups and subgroups, by name; whoever has none comes last. The rows keep their order. */
export function gather(rows: readonly GuestRow[], by: GatherBy): Gathered[] {
  const held = new Map<string, Gathered>();
  for (const row of rows) {
    const name = by === "family" ? row.family : row.group;
    // Keyed on the family or group itself: two can share a name.
    const id = name === "" ? "" : ((by === "family" ? row.guest.familyId : (row.guest.subgroupId ?? row.guest.groupId)) ?? "");
    const section = held.get(id) ?? { id, name, rows: [], replied: 0, asked: 0 };
    section.rows.push(row);
    if (!row.guest.plusOneOf) section.asked++;
    if (!row.guest.plusOneOf && row.guest.rsvpStatus !== "pending") section.replied++;
    held.set(id, section);
  }
  return [...held.values()].sort((a, b) => Number(a.id === "") - Number(b.id === "") || compare(a.name, b.name));
}

/** How many have replied, in all and by group. A "can't say yet" is still waiting; a plus-one answers through their host and is not counted on their own. */
export function replyProgress(rows: readonly GuestRow[]): { replied: number; total: number; groups: Array<{ name: string; replied: number; total: number }> } {
  const counted = rows.filter((row) => !row.guest.plusOneOf);
  const done = (row: GuestRow) => row.guest.rsvpStatus !== "pending";
  const by = new Map<string, { name: string; replied: number; total: number }>();
  for (const row of counted) {
    // Keyed on the group itself: two groups can share a name.
    const key = row.guest.groupId ?? "";
    const entry = by.get(key) ?? { name: row.group.split(" · ")[0] || "No group", replied: 0, total: 0 };
    entry.total++;
    if (done(row)) entry.replied++;
    by.set(key, entry);
  }
  return { replied: counted.filter(done).length, total: counted.length, groups: [...by.values()].sort((a, b) => compare(a.name, b.name)) };
}
