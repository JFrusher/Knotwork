import type { CallSheet } from "@/lib/suppliers/callSheet";
import { TABLE_KIND_NAMES, type VenuePage } from "@/lib/venues/page";
import { formatClock } from "@/lib/minutes";
import { withoutContacts } from "./guard";
import { matcher, redact, type Named } from "./mentions";

/**
 * What Charis is told when she is not helping a couple or their planner: a
 * venue's own page, or one supplier's call sheet, and nothing else.
 * Built in the browser. Every field is named here; nothing is spread.
 */
export const SHEET_CHARS = 16_000;
/** The most one message of the conversation may hold, her earlier answers included. */
export const SHEET_MESSAGE_CHARS = 2_000;

/** Public already, but for the email and phone, which never go to her. */
export function venueFacts(page: VenuePage | null): string {
  if (!page) return "They have not published a venue page yet.";
  // Cleaned field by field: a link in one must not take the rest of the page with it.
  return JSON.stringify({
    name: withoutContacts(page.name),
    mostGuestsSeated: page.maxGuests,
    tables: page.stock.map((row) => ({ kind: TABLE_KIND_NAMES[row.type], size: withoutContacts(row.size), seats: row.seats, quantity: row.quantity })),
    suggestedLayouts: page.layouts.map(({ name, room }) => {
      const tables = Object.values(room.tables ?? {});
      return { name: withoutContacts(name), tables: tables.length, seats: tables.reduce((sum, table) => sum + (table.capacity ?? 0), 0) };
    }),
  });
}

/**
 * A supplier's sheet with the people the app can name swapped for codes: the
 * couple (C1, C2), the supplier (S1) and their people (P1…). The planner's
 * name and contact details, and the floor plan, are left out.
 * shortcut: a name typed into a job or the running order that is none of these goes as typed; the privacy policy says so.
 */
export function supplierFacts(sheet: CallSheet) {
  const named: Named[] = [];
  const names: Record<string, string> = {};
  const add = (code: string, full: string) => {
    const [first, ...rest] = full.trim().split(/\s+/);
    names[code] = full.trim();
    named.push({ code, full, first, last: rest.at(-1) });
  };
  sheet.wedding.names.split(/\s*(?:&|\+|,|\/|\band\b)\s*/i).filter(Boolean).forEach((name, i) => add(`C${i + 1}`, name));
  // A business name only whole: its words ("The", "Flowers") are everyday ones.
  names.S1 = sheet.supplier;
  named.push({ code: "S1", full: sheet.supplier });
  sheet.people.forEach((name, i) => add(`P${i + 1}`, name));
  const people = matcher(named);
  const hide = (text: string) => redact(withoutContacts(text), people);
  const parts = (events: NonNullable<CallSheet["wholeDay"]>) =>
    events.map((e) => ({ time: `${formatClock(e.startMin)}–${formatClock(e.endMin)}`, what: hide(e.label), where: hide(e.location) }));
  const facts = JSON.stringify({
    couple: Object.keys(names).filter((code) => code.startsWith("C")),
    supplier: "S1",
    venue: hide(sheet.wedding.venue),
    date: sheet.wedding.date,
    noteForYou: typeof sheet.note === "string" ? hide(sheet.note) : undefined,
    arrive: sheet.arrival || "not set yet",
    yourPeople: Object.keys(names).filter((code) => code.startsWith("P")),
    yourJobs: sheet.jobs.map((j) => ({ job: hide(j.label), when: j.when, where: hide(j.where), during: hide(j.during) })),
    toDoBeforeTheDay: sheet.before.map((j) => ({ job: hide(j.label), by: j.by })),
    yourPartsOfTheDay: parts(sheet.calendar?.events ?? []),
    wholeDay: sheet.wholeDay ? parts(sheet.wholeDay) : undefined,
    numbers: sheet.numbers && { ...sheet.numbers, courses: sheet.numbers.courses.map(({ course, count }) => ({ course: hide(course), count })) },
    dietsByTable: sheet.diets?.map(({ table, counts }) => ({ table: hide(table), counts })),
    otherSittings: sheet.sittings?.map(({ name, diets }) => ({ sitting: hide(name), dietsByTable: diets?.map(({ table, counts }) => ({ table: hide(table), counts })) })),
  });
  return { facts, names, hide };
}
