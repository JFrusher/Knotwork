import type { Knotwork } from "@jfrusher/knotwork";
import { isComing, readGuests, readSeating } from "@/lib/model/slices";
import { dining } from "@/lib/rsvp/dining";

/** What is left to do before Charis can seat well. */
export type Finding =
  | { kind: "ungrouped"; guestIds: string[] }
  | { kind: "oversize"; groupId: string; size: number; tableSeats: number }
  | { kind: "singleton"; groupId: string }
  | { kind: "orphan-subgroup"; subgroupId: string };

/**
 * Where the grouping stands, most important first: guests in no group,
 * subgroup or family; groups too big for any table; subgroups whose group has
 * gone; groups of one. A plus-one is with whoever they came with, so is never
 * asked about on their own. Charis says what she finds; she never edits groups.
 */
export function groupingReport(doc: Knotwork): Finding[] {
  const coming = dining(doc);
  const seating = readSeating(doc);

  const ungrouped = coming.filter((g) => !g.groupId && !g.subgroupId && !g.familyId && !g.plusOneOf).map((g) => g.id).sort();
  const sizes = new Map<string, number>();
  for (const g of coming) if (g.groupId) sizes.set(g.groupId, (sizes.get(g.groupId) ?? 0) + 1);
  const biggest = Math.max(0, ...Object.values(seating.tables).map((t) => t.capacity));
  const known = Object.keys(seating.groups);

  // The suite's reader keeps no parent link on a subgroup; the stored one says which group it sits under.
  const stored = (doc.seating as { subgroups?: Record<string, { parentGroupId?: unknown }> }).subgroups ?? {};
  const orphans = Object.entries(stored)
    .filter(([, s]) => typeof s?.parentGroupId === "string" && !known.includes(s.parentGroupId))
    .map(([id]) => id)
    .sort();

  return [
    ...(ungrouped.length > 0 ? [{ kind: "ungrouped", guestIds: ungrouped } as const] : []),
    ...(biggest > 0
      ? [...sizes].filter(([, size]) => size > biggest).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)).map(([groupId, size]) => ({ kind: "oversize", groupId, size, tableSeats: biggest }) as const)
      : []),
    ...orphans.map((subgroupId) => ({ kind: "orphan-subgroup", subgroupId }) as const),
    ...[...sizes].filter(([, size]) => size === 1).map(([groupId]) => ({ kind: "singleton", groupId }) as const).sort((a, b) => (a.groupId < b.groupId ? -1 : 1)),
  ];
}
