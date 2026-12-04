import type { Knotwork } from "@jfrusher/knotwork";
import { newId } from "@/lib/model/ids";
import { readGuests, readSeating } from "@/lib/model/slices";
import type { Constraint } from "@/lib/model/types";
import { contactDetails } from "./guard";
import type { Matcher } from "./mentions";

/**
 * What the couple asked Charis to remember: "keep Mum and Dad apart", "Sam
 * hates speeches". Kept in the wedding, in the `charis` slice, so both of them
 * share what she knows and it lasts beyond a conversation. Sent to her with
 * every question, with names swapped for codes like everything else.
 */
export interface Note {
  id: string;
  text: string;
  /** The seating rule it made, when it named two guests to keep apart or together: the app checks it on every move. */
  rule?: string;
}

export interface Rule {
  kind: Constraint["kind"];
  guestIds: [string, string];
}

/** The most she keeps, and the longest each: notes go with every question. */
export const MAX_NOTES = 30;
export const MAX_NOTE_CHARS = 240;

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);

export function readNotes(doc: Knotwork): Note[] {
  const notes = (doc.charis as Raw)["notes"];
  if (!Array.isArray(notes)) return [];
  return notes
    .filter(isRecord)
    .flatMap((note) =>
      typeof note["id"] === "string" && typeof note["text"] === "string"
        ? [{ id: note["id"], text: note["text"], ...(typeof note["rule"] === "string" ? { rule: note["rule"] } : {}) }]
        : [],
    );
}

// "Keep Ann and Bea apart", "never seat Ann near Bea"; "Ann and Bea together", "seat Ann with Bea".
const APART = /n['’]?t\b|\b(apart|away from|separate|split up|not|never|cannot)\b/i;
const TOGETHER = /\b(together|with|next to|beside|same table|near)\b/i;

/**
 * The seating rule a note makes: two guests, each named so there is no doubt
 * who, kept apart or together. Null for anything else, which stays a note for
 * Charis to keep in mind. Found here, on the device: no call to her.
 */
export function ruleIn(text: string, people: Matcher, ids: Record<string, string>, made: Constraint[], picks: Record<string, string | null> = {}): Rule | null {
  // Who each name is, where that is sure: the one the person picked, or the only one it can be.
  const sure = people.find(text).flatMap((mention) => {
    if (mention.key in picks) return picks[mention.key] ? [picks[mention.key]!] : [];
    return mention.codes.length === 1 && !mention.plural && !mention.guess ? mention.codes : [];
  });
  const guests = [...new Set(sure.filter((code) => code.startsWith("G")))];
  if (guests.length !== 2) return null;
  const kind = APART.test(text) ? "apart" : TOGETHER.test(text) ? "together" : null;
  if (!kind) return null;
  const [a, b] = guests.map((code) => ids[code]!) as [string, string];
  // One rule to a pair, as the seating plan keeps it.
  if (made.some(({ guestIds: [x, y] }) => (x === a && y === b) || (x === b && y === a))) return null;
  return { kind, guestIds: [a, b] };
}

/** The `seating` slice with the rule added, as the seating plan's own rules are kept. */
export function withRule(seating: unknown, rule: Rule, id: string, note: string): Raw {
  const raw = isRecord(seating) ? seating : {};
  const rules = Array.isArray(raw["constraints"]) ? raw["constraints"] : [];
  return { ...raw, constraints: [...rules, { id, kind: rule.kind, guestIds: rule.guestIds, note }] };
}

export function withoutRule(seating: unknown, id: string): Raw {
  const raw = isRecord(seating) ? seating : {};
  const rules = Array.isArray(raw["constraints"]) ? raw["constraints"] : [];
  return { ...raw, constraints: rules.filter((rule) => !isRecord(rule) || rule["id"] !== id) };
}

/** Notes whose rule the seating breaks now, and where: apart at one table, or together at two. */
export function broken(doc: Knotwork): Array<{ note: Note; where: string }> {
  const guests = readGuests(doc);
  const seating = readSeating(doc);
  const label = (id: string) => seating.tables[id]?.label ?? "a table";
  return readNotes(doc).flatMap((note) => {
    const rule = note.rule ? seating.constraints.find((c) => c.id === note.rule) : undefined;
    if (!rule) return [];
    const [a, b] = rule.guestIds.map((id) => guests[id]?.assignedTableId ?? null);
    if (!a || !b) return [];
    if (rule.kind === "apart" && a === b) return [{ note, where: `They're both at ${label(a)} now.` }];
    if (rule.kind === "together" && a !== b) return [{ note, where: `They're at ${label(a)} and ${label(b)} now.` }];
    return [];
  });
}

/** "Remember that Mum is vegan" → "Mum is vegan"; anything else → null. */
export function toRemember(said: string): string | null {
  const match = /^\s*(?:(?:please|charis)[,\s]+)*(?:remember|note|don'?t forget)(?:\s+that)?[,:\s]+([\s\S]+)$/i.exec(said);
  const what = match?.[1]?.trim().replace(/[.\s]+$/, "");
  return what ? what[0]!.toUpperCase() + what.slice(1) : null;
}

/** Why this cannot be kept, in words for the person, or null when it can. */
export function cannotKeep(text: string, notes: Note[]): string | null {
  const kind = contactDetails(text);
  if (kind) return `I can't keep ${kind}: it would go to me with every question. Leave it out and tell me again.`;
  if (text.length > MAX_NOTE_CHARS) return `That's a lot to keep. Say it in under ${MAX_NOTE_CHARS} characters.`;
  if (notes.length >= MAX_NOTES) return `I'm keeping ${MAX_NOTES} things already. Forget one first.`;
  return null;
}

/** The `charis` slice with a note added, the rest of it as it was. */
export function withNote(slice: unknown, text: string, rule?: string): Raw {
  const raw = isRecord(slice) ? slice : {};
  const notes = Array.isArray(raw["notes"]) ? raw["notes"] : [];
  return { ...raw, notes: [...notes, { id: newId("note"), text, ...(rule ? { rule } : {}) }] };
}

export function withoutNote(slice: unknown, id: string): Raw {
  const raw = isRecord(slice) ? slice : {};
  const notes = Array.isArray(raw["notes"]) ? raw["notes"] : [];
  return { ...raw, notes: notes.filter((note) => !isRecord(note) || note["id"] !== id) };
}
