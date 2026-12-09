import type { Knotwork } from "@jfrusher/knotwork";
import { guestName, isComing, readGuests, readSeating } from "@/lib/model/slices";
import { parseSeatingBrief, readSeatingBrief, type SeatingBrief } from "./brief";

export type PinResult = { ok: true; brief: SeatingBrief } | { ok: false; reason: string };

/**
 * Lock guests to a table so the engine never moves them. Refused, with the
 * reason, when the table lacks the seats or two of the guests must be kept
 * apart. A guest pinned again goes to the new table.
 */
export function pinGuests(doc: Knotwork, guestIds: readonly string[], tableId: string): PinResult {
  const seating = readSeating(doc);
  const guests = readGuests(doc);
  const table = seating.tables[tableId];
  if (!table) return { ok: false, reason: "There is no such table." };
  for (const id of guestIds) {
    const guest = guests[id];
    if (!guest) return { ok: false, reason: "There is no such guest." };
    if (!isComing(guest)) return { ok: false, reason: `${guestName(guest)} has declined, so there is nothing to pin.` };
  }
  const brief = readSeatingBrief(doc);
  const there = [...new Set([...Object.entries(brief.pins).filter(([id, tb]) => tb === tableId && !guestIds.includes(id)).map(([id]) => id), ...guestIds])];
  if (there.length > table.capacity) return { ok: false, reason: `${table.label} has ${table.capacity} seats, and ${there.length} would be pinned to it.` };
  for (const c of seating.constraints) {
    const [a, b] = c.guestIds;
    if (c.kind === "apart" && there.includes(a) && there.includes(b)) {
      return { ok: false, reason: `${guestName(guests[a]!)} and ${guestName(guests[b]!)} must be kept apart, so they cannot both be pinned to ${table.label}.` };
    }
  }
  return { ok: true, brief: { ...brief, pins: { ...brief.pins, ...Object.fromEntries(guestIds.map((id) => [id, tableId])) } } };
}

export function unpinGuests(doc: Knotwork, guestIds: readonly string[]): SeatingBrief {
  const brief = readSeatingBrief(doc);
  return { ...brief, pins: Object.fromEntries(Object.entries(brief.pins).filter(([id]) => !guestIds.includes(id))) };
}

export interface StalePin {
  guestId: string;
  why: "declined" | "no such guest" | "no such table";
}

/** Pins that point at nothing now: the guest or table is gone, or the guest declined. Sorted by guest. */
export function stalePins(doc: Knotwork): StalePin[] {
  const guests = readGuests(doc);
  const tables = readSeating(doc).tables;
  return Object.entries(readSeatingBrief(doc).pins)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .flatMap(([guestId, tableId]): StalePin[] => {
      const guest = guests[guestId];
      if (!tables[tableId]) return [{ guestId, why: "no such table" }];
      if (!guest) return [{ guestId, why: "no such guest" }];
      return isComing(guest) ? [] : [{ guestId, why: "declined" }];
    });
}

/** The pins the engine honours: every one that is not stale. */
export function livePins(doc: Knotwork): Record<string, string> {
  const stale = new Set(stalePins(doc).map((p) => p.guestId));
  return Object.fromEntries(Object.entries(readSeatingBrief(doc).pins).filter(([id]) => !stale.has(id)));
}

/**
 * The pins after guests were moved by hand: a pinned guest seated at another
 * table takes their pin there, and a pin for a guest who is gone is dropped.
 * Null when nothing changed. A pinned guest taken off their table keeps the pin.
 */
export function followMoves(storedBrief: unknown, guests: Record<string, { assignedTableId: string | null }>): Record<string, string> | null {
  const pins = parseSeatingBrief(storedBrief).pins;
  const next: Record<string, string> = {};
  for (const [id, tableId] of Object.entries(pins)) {
    const guest = guests[id];
    if (!guest) continue;
    next[id] = guest.assignedTableId ?? tableId;
  }
  const same = Object.keys(pins).length === Object.keys(next).length && Object.entries(pins).every(([id, tb]) => next[id] === tb);
  return same ? null : next;
}

/** The write that sets the pins, keeping whatever else the stored brief holds. */
export function pinsWrite(raw: Record<string, unknown>, pins: Record<string, string>): ["seatingBrief", unknown] {
  const stored = raw["seatingBrief"];
  return ["seatingBrief", { ...(typeof stored === "object" && stored !== null ? stored : {}), pins }];
}
