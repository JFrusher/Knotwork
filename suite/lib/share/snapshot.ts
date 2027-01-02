import type { WallElement } from "@/apps/seating/store/types";
import type { GuestBlock } from "@/lib/ceremony/guestCopy";
import { guestName, isComing } from "@/lib/model/slices";
import { seatsOf } from "@/lib/model/seats";
import type { Guest, Seating, Space, Table } from "@/lib/model/types";

/**
 * What a guest is allowed to see.
 *
 * This is the security boundary of the whole sharing feature. Everything
 * published to a guest-facing link passes through here, and it is an allow-list
 * rather than a deny-list on purpose: a field added to `Guest` next year is
 * excluded by default instead of being published because nobody remembered to
 * exclude it.
 *
 * Ported from Tableaux's `server/lib/shareSanitize.js`, which took the same
 * position for the same reason.
 */

export interface SharedGuest {
  /** As printed on the place card. Nothing else about them. */
  name: string;
  table: string | null;
  /** Labels repeat ("Table 1" on every row), so the plan finds the table by this. Absent from an older link. */
  tableId?: string | null;
  seat: number | null;
  /** Where they sit at further sittings, such as dinner. Only where there are any. */
  also?: string;
  /** Their table at each of the snapshot's `sittings`, in that order. */
  at?: Array<{ table: string; tableId: string; seat: number | null } | null>;
}

export interface SharedTable {
  id: string;
  label: string;
  x: number;
  y: number;
  type: string;
  capacity: number;
  rotation: number;
  /** The table's real footprint and chair layout, so the plan draws what the couple drew. Absent from an older link. */
  sizeUnits?: Table["sizeUnits"];
  perSideSeats?: Table["perSideSeats"];
  seatArcRange?: Table["seatArcRange"];
}

/** The floor the tables stand on: its outline and labelled areas, nothing a guest is named in. */
export interface SharedRoom {
  pixelsPerUnit: number;
  /** The couple's choices for how the guest's own table is shown. */
  animate: boolean;
  markSeat: boolean;
  spaces: Space[];
  zones: Array<{ label: string; x: number; y: number; width: number; height: number }>;
  /** On a venue's own page only: guests are not sent them. */
  pillars?: Array<{ x: number; y: number; r: number }>;
  /** Doors and openings, on a venue's own page only, as pillars are. */
  walls?: WallElement[];
}

/** One part of the order of service, as the guests' booklet prints it. */
export interface SharedPart {
  title: string;
  author: string;
  note: string;
  people: string[];
  music: string[];
  lines: string[];
  passages: Array<{ text: string; layout: "poem" | "prose" | "responses" }>;
}

export interface ShareSnapshot {
  coupleNames: string;
  venueName: string;
  date: string;
  guests: SharedGuest[];
  /** Only when the couple asks for the plan to be shown, not just searched. */
  tables: SharedTable[] | null;
  /** With `tables`; absent from an older link, which draws the tables alone. */
  room?: SharedRoom | null;
  /** The rooms of further sittings, such as dinner. With `tables`, and only where there are any. */
  sittings?: Array<{ name: string; tables: SharedTable[]; room: SharedRoom }>;
  /**
   * The order of service, only when the couple chose to put it here: the same
   * parts their printed booklet has. Absent from a link published before it
   * could be, which reads as none.
   */
  ceremony?: SharedPart[] | null;
  publishedAt: string;
}

interface ShareOptions {
  /** Draw the room, rather than only answering "where do I sit?". */
  showPlan: boolean;
  /** The guests' copy of the ceremony, when the couple chose to share it; null otherwise. */
  ceremony: GuestBlock[] | null;
  /** `otherSeats` of the wedding. */
  others?: ReadonlyMap<string, string>;
  /** The further sittings, each with its own room and tables. */
  sittings?: Array<{ name: string; seating: Seating }>;
}

/**
 * Reduce a wedding to a guest-facing snapshot.
 *
 * Names and table numbers. No email addresses, no phone numbers, no dietary
 * requirements, no notes, no RSVP status, no groups, no constraints, no crew,
 * no timeline — except the order of service, when the couple asks for it,
 * which is exactly what their printed booklet tells every guest. A guest looking up their table has no business knowing who is
 * coeliac, and the couple should not have to trust a redaction they cannot see.
 */
export function shareSnapshot(
  guests: Record<string, Guest>,
  seating: Seating,
  event: { coupleNames: string; venueName: string; date: string },
  options: ShareOptions,
): ShareSnapshot {
  const seatOf = seatsOf(seating);
  const sittings = options.showPlan ? (options.sittings ?? []) : [];
  const seatAt = sittings.map((s) => seatsOf(s.seating));

  const shared: SharedGuest[] = [];
  for (const guest of Object.values(guests)) {
    // Somebody who has declined is not at the wedding, and publishing that they
    // were invited and said no is not the couple's to publish.
    if (!isComing(guest)) continue;
    const at = seatOf.get(guest.id);
    const name = guestName(guest);
    if (!name) continue;
    const also = options.others?.get(guest.id);
    const later = seatAt.map((seats) => {
      const there = seats.get(guest.id);
      return there ? { table: there.table, tableId: there.tableId, seat: there.seat } : null;
    });
    shared.push({ name, table: at?.table ?? null, tableId: at?.tableId ?? null, seat: at?.seat ?? null, ...(also ? { also } : {}), ...(later.length ? { at: later } : {}) });
  }

  shared.sort((a, b) => a.name.localeCompare(b.name));

  return {
    coupleNames: event.coupleNames,
    venueName: event.venueName,
    date: event.date,
    guests: shared,
    tables: options.showPlan ? sharedTables(seating) : null,
    room: options.showPlan ? sharedRoom(seating) : null,
    ...(sittings.length ? { sittings: sittings.map((s) => ({ name: s.name, tables: sharedTables(s.seating), room: sharedRoom(s.seating) })) } : {}),
    // Field by field: a part learning something new is not published by it.
    ceremony:
      options.ceremony?.map((part) => ({
        title: part.title,
        author: part.author,
        note: part.note,
        people: [...part.people],
        music: [...part.music],
        lines: [...part.lines],
        passages: part.passages.map((passage) => ({ text: passage.text, layout: passage.layout })),
      })) ?? null,
    publishedAt: new Date().toISOString(),
  };
}

/** Field by field, as the room: a table learning a new field is not published by it. */
export function sharedTables(seating: Seating): SharedTable[] {
  return Object.values(seating.tables)
    .map((t) => ({
      id: t.id,
      label: t.label,
      x: t.x,
      y: t.y,
      type: t.type,
      capacity: t.capacity,
      rotation: t.rotation,
      sizeUnits: t.sizeUnits,
      perSideSeats: t.perSideSeats,
      seatArcRange: t.seatArcRange,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
}

/** Field by field, so a space learning a new field is not published by it. */
export function sharedRoom(seating: Seating): SharedRoom {
  return {
    pixelsPerUnit: seating.settings.pixelsPerUnit,
    animate: seating.settings.guestRoomAnimate,
    markSeat: seating.settings.guestRoomMarkSeat,
    spaces: seating.room.spaces.map((sp) =>
      sp.shape === "rect"
        ? { id: sp.id, label: sp.label, shape: "rect", x: sp.x, y: sp.y, width: sp.width, height: sp.height, backgroundColour: sp.backgroundColour }
        : { id: sp.id, label: sp.label, shape: "polygon", x: sp.x, y: sp.y, vertices: sp.vertices.map((v) => ({ x: v.x, y: v.y })), backgroundColour: sp.backgroundColour },
    ),
    zones: Object.values(seating.zones).map((z) => ({ label: z.label, x: z.x, y: z.y, width: z.width, height: z.height })),
  };
}

const COMBINING = /[̀-ͯ]/g;

const normalise = (value: string): string =>
  value
    .normalize("NFKD")
    .replace(COMBINING, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * Find a guest's table by name.
 *
 * Two characters minimum, and at most a handful of matches, so the box cannot
 * be used to walk the whole list a letter at a time. The snapshot is already
 * decrypted in the guest's own browser by this point — this is about not
 * turning a lookup into a directory, which is a courtesy to the other guests
 * rather than a hard boundary.
 */
export function findSeat(
  snapshot: ShareSnapshot,
  query: string,
  limit = 5,
): SharedGuest[] {
  const q = normalise(query);
  if (q.length < 2) return [];
  const matches: SharedGuest[] = [];
  for (const guest of snapshot.guests) {
    if (!normalise(guest.name).includes(q)) continue;
    matches.push(guest);
    if (matches.length >= limit) break;
  }
  return matches;
}
