import type { Knotwork } from "@jfrusher/knotwork";
import type { SolveInput } from "@jfrusher/knotwork/seating";
import type { Guest, Table } from "@/lib/model/types";
import type { SliceName } from "@jfrusher/knotwork";
import { readGuests, readSeating } from "@/lib/model/slices";
import { sideBySide, type Chair } from "@/lib/seating/neighbours";

/** Numbered chairs for a next-to wish: which guest takes which, and what that changes. */
export type Chairs = (table: Table, pixelsPerUnit: number) => readonly Chair[];
/** The chairs to give the guests of each table where two are wanted side by side. */
export type Sides = Map<string, Array<string | null>>;

/** Chairs for the tables where a next-to pair has landed, and the wishes no chairs could be found for. */
export function chairsFor(doc: Knotwork, input: SolveInput, assignment: Record<string, string>, members: Map<string, Guest>, chairs: Chairs | undefined): { sides: Sides; apart: Set<number> } {
  const wanted = new Map<string, Array<{ index: number; pair: [string, string] }>>();
  input.brief.rules.forEach((rule, index) => {
    if (rule.kind !== "nextTo") return;
    const pair = rule.guestIds as [string, string];
    const table = assignment[pair[0]];
    if (table && assignment[pair[1]] === table) wanted.set(table, [...(wanted.get(table) ?? []), { index, pair }]);
  });
  const sides: Sides = new Map();
  const apart = new Set<number>();
  if (wanted.size === 0) return { sides, apart };
  if (!chairs) throw new Error("Seating two side by side needs to know where the chairs are.");
  const seating = readSeating(doc);
  for (const [tableId, pairs] of wanted) {
    const table = seating.tables[tableId]!;
    const where = chairs(table, seating.settings.pixelsPerUnit);
    // A sweetheart table has no chairs drawn: the two at it are side by side as they are.
    if (where.length === 0) continue;
    const stays = Object.values(readGuests(doc)).filter((g) => g.assignedTableId === tableId && !members.has(g.id));
    const present = [...stays.map((g) => g.id), ...Object.keys(assignment).filter((id) => assignment[id] === tableId && members.has(id))];
    // An over-full table has guests with no chair, so it is left as it is.
    const made = present.length <= where.length ? sideBySide(where, present, table.seatMode === "seat" ? table.assignedGuestIds : [], pairs.map((p) => p.pair)) : null;
    for (const { index, pair } of pairs) if (!made?.kept.some((k) => k[0] === pair[0] && k[1] === pair[1])) apart.add(index);
    if (made?.kept.length) sides.set(tableId, made.seats);
  }
  return { sides, apart };
}

/** Whether giving those chairs changes anything, which tables get numbered seats, and whether anyone numbered moves. */
export function chairChanges(doc: Knotwork, sides: Sides): { reorders: boolean; numbered: string[]; swapped: boolean } {
  const { tables } = readSeating(doc);
  const numbered = [...sides.keys()].filter((id) => tables[id]!.seatMode !== "seat").map((id) => tables[id]!.label);
  const swapped = [...sides].some(([id, seats]) => tables[id]!.seatMode === "seat" && tables[id]!.assignedGuestIds.some((guest, i) => guest !== null && seats.includes(guest) && seats[i] !== guest));
  const differs = ([id, seats]: [string, Array<string | null>]) => seats.some((guest, i) => (tables[id]!.assignedGuestIds[i] ?? null) !== guest);
  return { reorders: numbered.length > 0 || [...sides].some(differs), numbered, swapped };
}

/** The writes, with those tables given numbered seats in that order, and each guest's seat id to match. */
export function withChairs(writes: Array<[SliceName, unknown]>, sides: Sides): Array<[SliceName, unknown]> {
  if (sides.size === 0) return writes;
  return writes.map(([slice, value]) => {
    if (slice === "seating") {
      const seating = value as { tables: Record<string, object> };
      const tables = { ...seating.tables };
      for (const [id, seats] of sides) tables[id] = { ...tables[id], seatMode: "seat", assignedGuestIds: seats };
      return [slice, { ...seating, tables }];
    }
    if (slice !== "guests") return [slice, value];
    const guests = { ...(value as Record<string, object>) };
    // The seat id is the guest's place in the table's list, as Seating writes it.
    for (const [table, seats] of sides) seats.forEach((id, i) => id && (guests[id] = { ...guests[id], assignedSeatId: `seat_${table}_${i}` }));
    return [slice, guests];
  });
}

export const numberedNote = (labels: string[]) => (labels.length ? `${labels.join(" and ")} will have numbered seats, to put them side by side.` : "");
