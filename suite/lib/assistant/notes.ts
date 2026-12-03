import type { Knotwork } from "@jfrusher/knotwork";
import { newId } from "@/lib/model/ids";
import { contactDetails } from "./guard";

/**
 * What the couple asked Charis to remember: "keep Mum and Dad apart", "Sam
 * hates speeches". Kept in the wedding, in the `charis` slice, so both of them
 * share what she knows and it lasts beyond a conversation. Sent to her with
 * every question, with names swapped for codes like everything else.
 */
export interface Note {
  id: string;
  text: string;
}

/** The most she keeps, and the longest each: notes go with every question. */
export const MAX_NOTES = 30;
export const MAX_NOTE_CHARS = 240;

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);

export function readNotes(doc: Knotwork): Note[] {
  const notes = (doc.charis as Raw)["notes"];
  if (!Array.isArray(notes)) return [];
  return notes.filter(isRecord).flatMap((note) => (typeof note["id"] === "string" && typeof note["text"] === "string" ? [{ id: note["id"], text: note["text"] }] : []));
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
export function withNote(slice: unknown, text: string): Raw {
  const raw = isRecord(slice) ? slice : {};
  const notes = Array.isArray(raw["notes"]) ? raw["notes"] : [];
  return { ...raw, notes: [...notes, { id: newId("note"), text }] };
}

export function withoutNote(slice: unknown, id: string): Raw {
  const raw = isRecord(slice) ? slice : {};
  const notes = Array.isArray(raw["notes"]) ? raw["notes"] : [];
  return { ...raw, notes: notes.filter((note) => !isRecord(note) || note["id"] !== id) };
}
