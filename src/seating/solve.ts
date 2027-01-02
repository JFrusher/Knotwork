import type { SeatingTable } from "./types.js";
import { rng } from "./rng.js";
import { score, spread, tableScore, type Plan } from "./score.js";
import { apartMap, packedStart } from "./start.js";
import { whyAt } from "./why.js";

export interface SolveInput extends Plan {
  /** Guest id to table id: seated and not to move (already seated, pinned, or asked for). */
  frozen: Record<string, string>;
  seed: number;
  /** The plan as it stands. `solveAnnealed` moves people from it only for a better plan; `solve` takes no notice. */
  from?: Record<string, string>;
  /** Group id to its name, for the reasons. */
  groupNames?: Record<string, string>;
}

export interface SolveResult {
  /** Every guest placed, frozen ones included. */
  assignment: Record<string, string>;
  unplaced: Array<{ guestId: string; reason: string }>;
  score: number;
  byTable: Record<string, number>;
  /** Guest id to a few words on why they sit where they do. */
  why: Record<string, string>;
}

const RESTARTS = 2;
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * Seat everyone who can be seated: a packed start, then moves and swaps kept
 * only when the whole plan scores higher. Same input and seed, same plan;
 * tables and guests are taken in id order so the order they arrive in does not
 * matter. Never breaks capacity, an apart rule, or a frozen guest.
 */
export function solve(input: SolveInput): SolveResult {
  const plan: Plan = { ...input, tables: [...input.tables].sort(byId) };
  const tableIds = new Set(plan.tables.map((t) => t.id));
  // A freeze on a guest or table that is gone is no freeze: that guest is placed like anyone.
  const frozen = Object.fromEntries(Object.entries(input.frozen).filter(([id, tb]) => plan.guests.has(id) && tableIds.has(tb)));
  const apart = apartMap(plan);
  const start = packedStart(plan, frozen, apart);
  const movable = [...plan.guests.keys()].filter((id) => !(id in frozen) && !start.unplaced.includes(id)).sort();

  let best = start.at;
  let bestTotal = score(plan, best).total;
  // shortcut: re-scores two tables and the spread per step, fine to ~200 guests; go incremental beyond that.
  const budget = Math.min(4000, 30 * movable.length);
  for (let r = 0; r < RESTARTS && movable.length > 0 && plan.tables.length > 1; r++) {
    const { at, total } = improve(plan, start.at, movable, apart, input.seed + r * 7919, budget);
    if (total > bestTotal + 1e-9) [best, bestTotal] = [at, total];
  }

  const assignment: Record<string, string> = {};
  for (const [tableId, ids] of best) for (const id of ids) assignment[id] = tableId;
  const open = plan.tables.some((t) => (best.get(t.id)?.length ?? 0) < t.capacity);
  const unplaced = start.unplaced.sort().map((guestId) => ({
    guestId,
    reason: open ? "every table with room has someone they must be kept apart from" : "no table has a free seat",
  }));
  // A guest the plan has no table for at all (no tables) is unplaced too.
  for (const id of [...plan.guests.keys()].sort()) if (!(id in assignment) && !unplaced.some((u) => u.guestId === id)) unplaced.push({ guestId: id, reason: "no table has a free seat" });
  const final = score(plan, best);
  const why: Record<string, string> = {};
  for (const ids of best.values()) for (const id of ids) why[id] = whyAt(plan, id, ids.filter((o) => o !== id), input.groupNames ?? {});
  return { assignment, unplaced, score: final.total, byTable: final.byTable, why };
}

function improve(plan: Plan, from: Map<string, string[]>, movable: string[], apart: Map<string, Set<string>>, seed: number, budget: number) {
  const rand = rng(seed);
  const at = new Map([...from].map(([k, v]) => [k, [...v]]));
  const where = new Map<string, string>();
  for (const [tableId, ids] of at) for (const id of ids) where.set(id, tableId);
  const table = new Map<string, SeatingTable>(plan.tables.map((t) => [t.id, t]));
  const tab = new Map<string, number>(plan.tables.map((t) => [t.id, tableScore(plan, t, at.get(t.id)!)]));
  let rest = spread(plan, at);
  let total = [...tab.values()].reduce((s, v) => s + v, 0) + rest;

  const safe = (id: string, tableId: string, ignore?: string) => !apart.get(id) || ![...apart.get(id)!].some((o) => o !== ignore && at.get(tableId)!.includes(o));

  for (let i = 0; i < budget; i++) {
    const a = movable[Math.floor(rand() * movable.length)]!;
    const ta = where.get(a)!;
    const swap = rand() < 0.5;
    let b: string | null = null;
    let tb: string;
    if (swap) {
      b = movable[Math.floor(rand() * movable.length)]!;
      tb = where.get(b)!;
      if (tb === ta || !safe(a, tb, b) || !safe(b, ta, a)) continue;
    } else {
      tb = plan.tables[Math.floor(rand() * plan.tables.length)]!.id;
      if (tb === ta || at.get(tb)!.length >= table.get(tb)!.capacity || !safe(a, tb)) continue;
    }
    const oldA = at.get(ta)!;
    const oldB = at.get(tb)!;
    const newA = b ? [...oldA.filter((x) => x !== a), b] : oldA.filter((x) => x !== a);
    const newB = b ? [...oldB.filter((x) => x !== b), a] : [...oldB, a];
    at.set(ta, newA);
    at.set(tb, newB);
    const scoreA = tableScore(plan, table.get(ta)!, newA);
    const scoreB = tableScore(plan, table.get(tb)!, newB);
    const newRest = spread(plan, at);
    const delta = scoreA + scoreB + newRest - tab.get(ta)! - tab.get(tb)! - rest;
    if (delta > 1e-9) {
      tab.set(ta, scoreA);
      tab.set(tb, scoreB);
      rest = newRest;
      total += delta;
      where.set(a, tb);
      if (b) where.set(b, ta);
    } else {
      at.set(ta, oldA);
      at.set(tb, oldB);
    }
  }
  return { at, total };
}
