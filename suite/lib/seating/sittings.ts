import type { Knotwork } from "@jfrusher/knotwork";
import { isComing, readGuests } from "@/lib/model/slices";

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

/**
 * The wedding's further sittings. Anyone removed or not coming is out of their
 * chair here, whoever changed the guest list: an older copy of the app does not
 * know sittings exist, so it cannot clear them itself.
 */
export function readSittings(doc: Knotwork): Sitting[] {
  const list = (doc.sittings as Record<string, unknown>)["sittings"];
  const guests = readGuests(doc);
  const here = (id: unknown) => typeof id === "string" && guests[id] !== undefined && isComing(guests[id]);
  return (Array.isArray(list) ? list : []).flatMap((sitting) => {
    if (!isRecord(sitting) || typeof sitting["id"] !== "string") return [];
    const tables = Object.entries(isRecord(sitting["tables"]) ? sitting["tables"] : {}).flatMap(([id, table]) => {
      if (!isRecord(table)) return [];
      const seats = Array.isArray(table["assignedGuestIds"]) ? table["assignedGuestIds"] : [];
      // A seat-mode table's places are the seat numbers, so an emptied one stays.
      const assignedGuestIds = table["seatMode"] === "seat" ? seats.map((g) => (here(g) ? g : null)) : seats.filter(here);
      return [[id, { ...table, assignedGuestIds }] as const];
    });
    const name = typeof sitting["name"] === "string" ? sitting["name"] : "Another sitting";
    return [{ ...sitting, id: sitting["id"], name, tables: Object.fromEntries(tables) }];
  });
}
