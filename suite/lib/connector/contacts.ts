import { contactDetails } from "@/lib/assistant/guard";

/**
 * Contact details and postal addresses, and the secret RSVP answer keys are made from, never leave
 * Knotwork through the connector. Fields named
 * for them are dropped, and any text with one in it is shown as HIDDEN. An
 * edit coming back puts them all back from what is stored: Claude can change
 * the wedding around them, never see, set or wipe them.
 */
const KEYS = new Set(["email", "phone", "postalAddress", "secret"]);
export const HIDDEN = "[hidden: has contact details]";

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);

export function hide(value: unknown): unknown {
  if (typeof value === "string") return contactDetails(value) ? HIDDEN : value;
  if (Array.isArray(value)) return value.map(hide);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !KEYS.has(key)).map(([key, v]) => [key, hide(v)]));
}

/** A record's own name in a list: its id, or a timeline supplier's tag. */
const nameOf = (value: unknown) => (isRecord(value) ? (value["id"] ?? value["tag"]) : undefined);

/** `next`, as edited after `hide`, with every hidden thing taken back from `prev`. */
export function restore(next: unknown, prev: unknown): unknown {
  if (next === HIDDEN) return typeof prev === "string" && contactDetails(prev) ? prev : "";
  if (Array.isArray(next)) {
    const before = Array.isArray(prev) ? prev : [];
    return next.map((item, i) => {
      const name = nameOf(item);
      return restore(item, typeof name === "string" ? before.find((old) => nameOf(old) === name) : before[i]);
    });
  }
  if (!isRecord(next)) return next;
  const before = isRecord(prev) ? prev : {};
  const out: Raw = {};
  for (const [key, value] of Object.entries(next)) if (!KEYS.has(key)) out[key] = restore(value, before[key]);
  for (const key of KEYS) if (key in before) out[key] = before[key];
  return out;
}
