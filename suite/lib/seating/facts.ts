import type { Knotwork } from "@jfrusher/knotwork";
import { isComing, readGuests, readSeating } from "@/lib/model/slices";
import { readSeatingBrief } from "./brief";
import { dining } from "@/lib/rsvp/dining";

export type SeatingFacts = {
  tables: Array<{ label: string; fill: string; groups: string[]; note: string | null }>;
  /** Groups seated across more than one table, and across how many. */
  split: string[];
  /** Guests coming who have no table, by code. */
  unplaced: string[];
  /** The labels of the zones drawn on the floor plan. */
  zones: string[];
};

/**
 * What Charis needs to describe a seating plan in words, and nothing else:
 * guests only by code, table and group names run through `clean`.
 */
export function seatingFacts(doc: Knotwork, codeOf: Map<string, string>, clean: (text: string) => string): SeatingFacts {
  const seating = readSeating(doc);
  const coming = dining(doc);
  const pins = readSeatingBrief(doc).pins;
  const groupName = (id: string) => clean(seating.groups[id]?.name ?? "A group");
  const spans = new Map<string, Set<string>>();

  const tables = Object.values(seating.tables)
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
    .map((table) => {
      const here = coming.filter((g) => g.assignedTableId === table.id);
      const counts = new Map<string, number>();
      for (const g of here) {
        if (!g.groupId) continue;
        counts.set(g.groupId, (counts.get(g.groupId) ?? 0) + 1);
        spans.set(g.groupId, (spans.get(g.groupId) ?? new Set()).add(table.id));
      }
      const pinned = here.filter((g) => pins[g.id] === table.id).length;
      const groups = [...counts].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).slice(0, 3).map(([id, n]) => `${groupName(id)} (${n})`);
      return { label: clean(table.label), fill: `${here.length}/${table.capacity}`, groups, note: pinned > 0 ? `${pinned} pinned here` : null };
    });

  return {
    tables,
    split: [...spans].filter(([, at]) => at.size > 1).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, at]) => `${groupName(id)}: ${at.size} tables`),
    zones: Object.values(seating.zones).map((z) => clean(z.label)),
    unplaced: coming.filter((g) => g.assignedTableId === null).map((g) => codeOf.get(g.id)!).filter(Boolean),
  };
}
