import type { Knotwork } from "@jfrusher/knotwork";
import { cached, isComing, readGuests } from "@/lib/model/slices";
import { eveningOnly } from "@/lib/rsvp/dining";

/** What of the `seating` slice each sitting has its own of. */
export const SITTING_OWN = ["room", "tables", "zones", "wallElements", "pillars", "snapshots"] as const;

/**
 * A further sitting of the same guests: its own name, room and tables, kept as
 * the `seating` slice keeps them. The first sitting is `seating` itself.
 */
export interface Sitting {
  id: string;
  name: string;
  tables: Record<string, Record<string, unknown>>;
  /** The room and what is drawn in it (`room`, `zones`, `wallElements`, `pillars`). */
  [drawn: string]: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Those still on the guest list, coming, and not only for the evening: the ones who hold a chair. */
export function stillComing(doc: Knotwork): (id: unknown) => boolean {
  const guests = readGuests(doc);
  const evening = eveningOnly(doc);
  return (id) => typeof id === "string" && guests[id] !== undefined && isComing(guests[id]) && !evening.has(id);
}

/** Tables as stored, with anyone `here` turns down out of their chair. */
export function withOnly(tables: unknown, here: (id: unknown) => boolean): Sitting["tables"] {
  return Object.fromEntries(
    Object.entries(isRecord(tables) ? tables : {}).flatMap(([id, table]) => {
      if (!isRecord(table)) return [];
      const seats = Array.isArray(table["assignedGuestIds"]) ? table["assignedGuestIds"] : [];
      // A seat-mode table's places are the seat numbers, so an emptied one stays.
      const assignedGuestIds = table["seatMode"] === "seat" ? seats.map((g) => (here(g) ? g : null)) : seats.filter(here);
      return [[id, { ...table, assignedGuestIds }] as const];
    }),
  );
}

/**
 * The wedding's further sittings. Anyone removed or not coming is out of their
 * chair here, whoever changed the guest list: an older copy of the app does not
 * know sittings exist, so it cannot clear them itself.
 */
export function readSittings(doc: Knotwork): Sitting[] {
  // As the other slice readers: anything that is not a slice reads as empty.
  const list = isRecord(doc.sittings) ? doc.sittings["sittings"] : [];
  const here = stillComing(doc);
  return (Array.isArray(list) ? list : []).flatMap((sitting) => {
    if (!isRecord(sitting) || typeof sitting["id"] !== "string") return [];
    const name = typeof sitting["name"] === "string" ? sitting["name"] : "Another sitting";
    return [{ ...sitting, id: sitting["id"], name, tables: withOnly(sitting["tables"], here) }];
  });
}

/** The wedding as it stands at one sitting: its room and tables in place of the first's, for anything that reads `seating`. */
export function atSitting(doc: Knotwork, sitting: Sitting): Knotwork {
  const shared = Object.entries(doc.seating as Record<string, unknown>).filter(([key]) => !(SITTING_OWN as readonly string[]).includes(key));
  return { ...doc, seating: { ...Object.fromEntries(shared), ...sitting } };
}

/**
 * The wedding as a printed piece made for one further sitting sees it: that
 * sitting's tables and no other. A sitting since removed has no tables, never
 * the first sitting's.
 */
export function onlySitting(doc: Knotwork, id: string): Knotwork {
  return cached(doc, `sitting.${id}`, () => {
    const sitting = readSittings(doc).find((s) => s.id === id) ?? { id, name: "", tables: {} };
    return { ...atSitting(doc, sitting), sittings: {} };
  });
}
