import type { SeatingGuest } from "./types.js";
import { tableScore, WEIGHTS, type Plan } from "./score.js";

type At = Map<string, string[]>;

/** Guest id to the guests they must be kept apart from. */
export function apartMap(plan: Plan): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const c of plan.constraints) {
    if (c.kind !== "apart") continue;
    const [a, b] = c.guestIds;
    out.set(a, (out.get(a) ?? new Set()).add(b));
    out.set(b, (out.get(b) ?? new Set()).add(a));
  }
  return out;
}

/**
 * A sensible first plan: families whole, then subgroups, then groups, the
 * largest groups first, each unit at the table that suits it best (where its
 * group already sits, or nearest to it) and split only when no table has room
 * for all of it.
 *
 * `frozen` guests are put down first and never move. Guests who fit nowhere
 * are returned as `unplaced`.
 */
export function packedStart(plan: Plan, frozen: Record<string, string>, apart: Map<string, Set<string>>): { at: At; unplaced: string[] } {
  const at: At = new Map(plan.tables.map((t) => [t.id, [] as string[]]));
  for (const [id, tableId] of Object.entries(frozen).sort(([a], [b]) => (a < b ? -1 : 1))) at.get(tableId)!.push(id);

  const movable = new Set([...plan.guests.keys()].filter((id) => !(id in frozen)));
  const hostOf = (g: SeatingGuest): SeatingGuest => (g.plusOneOf && movable.has(g.plusOneOf) ? (plan.guests.get(g.plusOneOf) ?? g) : g);
  const groupKey = (g: SeatingGuest) => g.groupId ?? `~${g.id}`;
  const units = new Map<string, SeatingGuest[]>();
  const homes = new Map<string, string>();
  for (const id of [...movable].sort()) {
    const g = plan.guests.get(id)!;
    const h = hostOf(g);
    // A household sits together whichever groups its people are in, filed under its first member's.
    const mine = [groupKey(h), h.subgroupId ?? "", h.familyId ?? "", h.familyId ? "" : h.id].join("|");
    const key = h.familyId ? (homes.get(h.familyId) ?? mine) : mine;
    if (h.familyId) homes.set(h.familyId, key);
    units.set(key, [...(units.get(key) ?? []), g]);
  }
  const groupSize = new Map<string, number>();
  for (const unit of units.values()) groupSize.set(groupKey(hostOf(unit[0]!)), (groupSize.get(groupKey(hostOf(unit[0]!))) ?? 0) + unit.length);
  const order = [...units.entries()].sort(([ka, a], [kb, b]) => {
    const ga = groupKey(hostOf(a[0]!));
    const gb = groupKey(hostOf(b[0]!));
    return groupSize.get(gb)! - groupSize.get(ga)! || (ga < gb ? -1 : ga > gb ? 1 : 0) || b.length - a.length || (ka < kb ? -1 : 1);
  });

  const distance = (a: string, b: string) => {
    const ta = plan.tables.find((t) => t.id === a)!;
    const tb = plan.tables.find((t) => t.id === b)!;
    return Math.hypot(ta.x - tb.x, ta.y - tb.y);
  };
  const far = Math.max(1, ...plan.tables.flatMap((a) => plan.tables.map((b) => distance(a.id, b.id))));
  const legal = (id: string, here: string[]) => !apart.get(id) || ![...apart.get(id)!].some((o) => here.includes(o));

  /** The best table for these guests together, or null when none has room and is safe for all of them. */
  const place = (unit: SeatingGuest[]): string | null => {
    const group = unit[0]!.groupId;
    const hosts = group ? plan.tables.filter((t) => at.get(t.id)!.some((id) => plan.guests.get(id)?.groupId === group)) : [];
    let best: { id: string; value: number; room: number } | null = null;
    for (const table of plan.tables) {
      const here = at.get(table.id)!;
      const room = table.capacity - here.length;
      if (room < unit.length || unit.some((g) => !legal(g.id, here) || unit.some((o) => o !== g && apart.get(g.id)?.has(o.id)))) continue;
      const ids = unit.map((g) => g.id);
      let value = tableScore(plan, table, [...here, ...ids]) - tableScore(plan, table, here);
      if (hosts.length > 0 && !hosts.some((h) => h.id === table.id)) value += WEIGHTS.near * unit.length * Math.max(...hosts.map((h) => 1 - distance(h.id, table.id) / far));
      const left = room - unit.length;
      if (!best || value > best.value + 1e-9 || (Math.abs(value - best.value) <= 1e-9 && left < best.room)) best = { id: table.id, value, room: left };
    }
    return best?.id ?? null;
  };

  const unplaced: string[] = [];
  for (const [, unit] of order) {
    const whole = place(unit);
    if (whole) {
      at.get(whole)!.push(...unit.map((g) => g.id));
      continue;
    }
    for (const g of unit) {
      const one = place([g]);
      if (one) at.get(one)!.push(g.id);
      else unplaced.push(g.id);
    }
  }
  return { at, unplaced };
}
