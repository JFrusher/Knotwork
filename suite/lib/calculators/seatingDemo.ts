import type { Knotwork, SliceName } from "@jfrusher/knotwork";
import { seatGuests } from "@/lib/guests/edit";
import { newGuest } from "@/lib/model/factories";
import { readGuests } from "@/lib/model/slices";
import { startTables, wantsStarter } from "./starters";
import { tablesFor } from "./tables";

/** The public seating-chart page and the front page's "try it" both seat typed names this way. */

type Raw = Record<string, unknown>;

/** One name per line (or semicolon): commas stay in, so "Patel, Maya" and "John Smith, Jr." are one guest each. */
export function parseNames(text: string): string[] {
  return text
    .split(/[\n;]/)
    .map((name) => name.trim())
    .filter(Boolean);
}

/** Names in the order given, filled table by table. */
export function tableNames(names: readonly string[], seats: number): string[][] {
  if (seats < 1) throw new Error("A table needs at least one seat.");
  const { tables } = tablesFor({ guests: names.length, seats, top: 0 });
  return Array.from({ length: tables }, (_, i) => names.slice(i * seats, (i + 1) * seats));
}

/** Whether the wedding already has guests or tables, which a demo must never replace. */
export function hasSeatingPlan(doc: Knotwork): boolean {
  return !wantsStarter("tables", doc) || Object.keys(readGuests(doc)).length > 0;
}

/** The guests and the round tables they sit at, ready to write to an empty wedding. */
export function keepSeating(doc: Knotwork, raw: Raw, names: readonly string[], seats: number): Array<[SliceName, unknown]> {
  if (names.length === 0) throw new Error("Add at least one guest.");
  if (hasSeatingPlan(doc)) throw new Error("This wedding already has guests or tables.");
  const chunks = tableNames(names, seats);
  const started = startTables(doc, raw, chunks.length, seats, "round");
  const seating = started.find(([slice]) => slice === "seating")![1] as Raw;
  const tableIds = Object.values(seating["tables"] as Record<string, { id: string; label: string }>)
    .sort((a, b) => Number(a.label.slice("Table ".length)) - Number(b.label.slice("Table ".length)))
    .map((table) => table.id);

  const added = names.map((name) => {
    const [firstName = "", ...rest] = name.split(/\s+/);
    return newGuest({ firstName, lastName: rest.join(" ") });
  });
  const guests = Object.fromEntries(added.map((guest) => [guest.id, guest]));
  const seated = chunks.reduce(
    (slices, _, i) => seatGuests(slices, added.slice(i * seats, (i + 1) * seats).map((guest) => guest.id), tableIds[i]!),
    { guests: guests as Raw, seating },
  );
  return [...started.filter(([slice]) => slice !== "seating"), ["guests", seated.guests], ["seating", seated.seating]];
}

/** Invented guests for "try the seating plan", so a first visit sees a full room without typing a name. */
export const SAMPLE_GUESTS = [
  "Maya Patel", "Tom Reilly", "Grace Okafor", "Luis Alvarez", "Hannah Brooks", "Sam Whitfield",
  "Priya Nair", "Ben Carter", "Chloe Dubois", "Marcus Hale", "Ines Costa", "Jack Morgan",
  "Aisha Rahman", "Owen Gallagher", "Sofia Rossi", "Daniel Kim", "Ruth Adler", "Felix Novak",
  "Nora Lindqvist", "Ethan Cole", "Zoe Fitzgerald", "Omar Haddad", "Lily Chen", "Noah Bennett",
];
