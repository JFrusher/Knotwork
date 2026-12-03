import type { Knotwork } from "@jfrusher/knotwork";
import { daysUntil, todayIso } from "@/lib/dates";
import { readiness } from "@/lib/model/readiness";
import { guestName, readCrew, readGuests, readSeating } from "@/lib/model/slices";
import { offers, type ActionId } from "./actions";

/**
 * What the assistant is told about the wedding, and the key to read its answers.
 *
 * Built in the browser, so personal data never reaches Knotwork's server, let
 * alone the model. Two rules make that hold:
 *
 * - An allowlist. Every field sent is named below; nothing is spread from a
 *   slice, because the readers keep fields they have no opinion about and an
 *   imported column could be anything.
 * - Pseudonyms. Every guest and crew member is a code (`G3`, `P2`). `names`
 *   maps them back, and never leaves the device.
 *
 * shortcut: free text the couple wrote themselves (table labels, group names,
 * the `readiness()` messages built from job and block labels) is sent with known
 * names swapped for codes. A name that is on no list, typed into a label, still
 * gets through. The server's `contactDetails` check catches emails, phones,
 * links and postcodes; it cannot catch a bare name. Upgrade if a label field is
 * ever found carrying them in practice.
 */
export interface AssistantContext {
  /** Sent to the model. */
  wedding: {
    date: string;
    daysUntil: number | null;
    venue: string;
    guests: Array<{
      code: string;
      rsvp: string;
      dietary: string;
      side: string;
      table: string | null;
      group: string | null;
      plusOneOf: string | null;
    }>;
    tables: Array<{ label: string; capacity: number; seated: number; designation: string | null }>;
    constraints: Array<{ kind: string; guests: string[] }>;
    todo: Array<{ severity: string; message: string }>;
    /** What Charis can offer to do right now. Counts only, no names. */
    actions: Array<{ id: ActionId; does: string }>;
  };
  /** Code to real name. Stays in the browser. */
  names: Record<string, string>;
  /** Code to guest or helper id, so Charis can say who she means. Stays in the browser. */
  ids: Record<string, string>;
  /** Real name to code, longest first: what `redact` swaps. Stays in the browser. */
  aliases: Alias[];
}

export function assistantContext(doc: Knotwork, raw: unknown, today: string = todayIso()): AssistantContext {
  const guests = Object.values(readGuests(doc));
  const seating = readSeating(doc);
  const crew = readCrew(doc);

  const names: Record<string, string> = {};
  const codeOf = new Map<string, string>();
  guests.forEach((guest, i) => {
    const code = `G${i + 1}`;
    codeOf.set(guest.id, code);
    names[code] = guestName(guest);
  });
  // A crew member who is also a guest already has a guest code.
  crew.people
    .filter((person) => !person.guestId || !codeOf.has(person.guestId))
    .forEach((person, i) => {
      const code = `P${i + 1}`;
      codeOf.set(person.id, code);
      names[code] = person.name;
    });

  const aliases = aliasesOf(guests, names);
  const clean = (text: string) => redact(text, aliases);
  const tableLabel = (id: string | null) => (id && seating.tables[id] ? clean(seating.tables[id].label) : null);
  const groupName = (id: string | null) => (id && seating.groups[id] ? clean(seating.groups[id].name) : null);

  return {
    names,
    ids: Object.fromEntries([...codeOf].map(([id, code]) => [code, id])),
    aliases,
    wedding: {
      date: doc.event.date,
      daysUntil: doc.event.date ? daysUntil(doc.event.date, today) : null,
      venue: clean(doc.event.venueName),
      guests: guests.map((guest) => ({
        code: codeOf.get(guest.id)!,
        rsvp: guest.rsvpStatus,
        // The category only. What the guest actually wrote (`dietaryRaw`) can be medical.
        dietary: guest.dietary,
        side: guest.side,
        table: tableLabel(guest.assignedTableId),
        group: groupName(guest.groupId),
        plusOneOf: guest.plusOneOf ? (codeOf.get(guest.plusOneOf) ?? null) : null,
      })),
      tables: Object.values(seating.tables).map((table) => ({
        label: clean(table.label),
        capacity: table.capacity,
        seated: guests.filter((guest) => guest.assignedTableId === table.id).length,
        designation: table.designation,
      })),
      constraints: seating.constraints.map((constraint) => ({
        kind: constraint.kind,
        guests: constraint.guestIds.map((id) => codeOf.get(id) ?? "unknown"),
        // No note: it is the couple's own words about two people, and can say why.
      })),
      todo: readiness(doc, raw, today).map((item) => ({ severity: item.severity, message: clean(item.message) })),
      actions: offers(doc),
    },
  };
}

/**
 * First names that are also words a person types about their wedding.
 * shortcut: a fixed list, so a rarer one ("Bill" the noun) is swapped in lower case; add to it as found.
 */
const WORDS = new Set([
  "will", "grace", "hope", "faith", "joy", "may", "june", "april", "august", "rose", "lily", "ivy", "holly",
  "iris", "dawn", "summer", "autumn", "pat", "mark", "bill", "frank", "ray", "rich", "guy", "chase", "max",
  "sunny", "honey", "cherry", "jack", "don", "rob", "sue", "bob", "art", "eve", "ruby", "pearl", "amber",
]);

/** A name, the code it becomes, and whether only that exact case counts. */
export type Alias = [name: string, code: string, exact?: boolean];

/**
 * Every way a person is written down, longest first so "Jo Smith" goes before "Jo".
 *
 * A first name on its own counts in any case ("zainab" is still her), except
 * the few that are also everyday words: those count only capitalised, so Will
 * goes but "will" stays a word. Two guests with the same one become both
 * codes, "G3 or G7", and the prompt says how to choose.
 */
function aliasesOf(guests: ReturnType<typeof readGuests>[string][], names: Record<string, string>): Alias[] {
  const byName = new Map<string, Alias>();
  const firsts = new Map<string, string[]>();
  guests.forEach((guest, i) => {
    const first = guest.firstName.trim();
    if (first) firsts.set(first, [...(firsts.get(first) ?? []), `G${i + 1}`]);
  });
  for (const [first, codes] of firsts) byName.set(first, [first, codes.join(" or "), WORDS.has(first.toLowerCase())]);
  for (const [code, name] of Object.entries(names)) if (name.trim()) byName.set(name.trim(), [name.trim(), code]);
  guests.forEach((guest, i) => {
    if (guest.knownAs.trim()) byName.set(guest.knownAs.trim(), [guest.knownAs.trim(), `G${i + 1}`]);
  });
  return [...byName.values()].sort(([a], [b]) => b.length - a.length);
}

/** Real names in `text` swapped for codes, as whole words, ignoring case. */
export function redact(text: string, aliases: Alias[]): string {
  return aliases.reduce(
    (out, [name, code, exact]) =>
      out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, exact ? "gu" : "giu"), code),
    text,
  );
}

/**
 * Codes in the model's answer swapped back for names, for the person reading it.
 *
 * `streaming`: a code at the very end may be half-arrived ("G1" of "G12"), so it
 * is left until the next word shows where it ends.
 */
export function reveal(text: string, names: Record<string, string>, streaming = false): string {
  const code = streaming ? /\b[GP]\d+\b(?=\D)/g : /\b[GP]\d+\b/g;
  return text.replace(code, (found) => names[found] || found);
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
