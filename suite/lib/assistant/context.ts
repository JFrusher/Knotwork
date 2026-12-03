import type { Knotwork } from "@jfrusher/knotwork";
import { daysUntil, todayIso } from "@/lib/dates";
import { readiness } from "@/lib/model/readiness";
import { guestName, readCrew, readGuests, readSeating } from "@/lib/model/slices";
import { offers, type ActionId } from "./actions";
import { fold, matcher, redact, type Matcher, type Named } from "./mentions";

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
    /** The two getting married, as codes. */
    couple: string[];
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
  /** Finds people in what is typed, to swap for codes. Stays in the browser. */
  people: Matcher;
}

export function assistantContext(doc: Knotwork, raw: unknown, today: string = todayIso()): AssistantContext {
  const guests = Object.values(readGuests(doc));
  const seating = readSeating(doc);
  const crew = readCrew(doc);

  const names: Record<string, string> = {};
  const codeOf = new Map<string, string>();
  const named: Named[] = [];
  guests.forEach((guest, i) => {
    const code = `G${i + 1}`;
    codeOf.set(guest.id, code);
    names[code] = guestName(guest);
    named.push({ code, full: guestName(guest), first: guest.firstName, last: guest.lastName, knownAs: guest.knownAs });
  });
  // A crew member who is also a guest already has a guest code.
  crew.people
    .filter((person) => !person.guestId || !codeOf.has(person.guestId))
    .forEach((person, i) => {
      const code = `P${i + 1}`;
      codeOf.set(person.id, code);
      names[code] = person.name;
      const [first, ...rest] = person.name.trim().split(/\s+/);
      named.push({ code, full: person.name, first, last: rest.join(" ") });
    });
  // The couple: their guest code when the guest list has them once, else a code of their own.
  const couple = doc.event.partners.filter((name) => name.trim()).map((name, i) => {
    const them = named.filter((n) => n.code.startsWith("G") && [n.first, n.full, n.knownAs].some((w) => w && fold(w) === fold(name)));
    if (them.length === 1) return them[0]!.code;
    const code = `C${i + 1}`;
    names[code] = name;
    named.push({ code, full: name, first: name.trim().split(/\s+/)[0] });
    return code;
  });

  const people = matcher(named);
  const clean = (text: string) => redact(text, people);
  const tableLabel = (id: string | null) => (id && seating.tables[id] ? clean(seating.tables[id].label) : null);
  const groupName = (id: string | null) => (id && seating.groups[id] ? clean(seating.groups[id].name) : null);

  return {
    names,
    ids: Object.fromEntries([...codeOf].map(([id, code]) => [code, id])),
    people,
    wedding: {
      date: doc.event.date,
      daysUntil: doc.event.date ? daysUntil(doc.event.date, today) : null,
      venue: clean(doc.event.venueName),
      couple,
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
 * Codes in the model's answer swapped back for names, for the person reading it.
 *
 * `streaming`: a code at the very end may be half-arrived ("G1" of "G12"), so it
 * is left until the next word shows where it ends.
 */
export function reveal(text: string, names: Record<string, string>, streaming = false): string {
  const code = streaming ? /\b[GPC]\d+\b(?=\D)/g : /\b[GPC]\d+\b/g;
  return text.replace(code, (found) => names[found] || found);
}

