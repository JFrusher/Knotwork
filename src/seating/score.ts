import type { SeatingConstraint, SeatingGuest, SeatingPriorities, SeatingRule, SeatingTable, SeatingZone } from "./types.js";

/**
 * What a good seating plan is, as one number.
 *
 * Pair terms start from what Charis's greedy seater already valued (a partner
 * 50, a pair the couple want together 40, family 8, subgroup 5, group 3), so
 * the engine is never worse at the basics. Everything else is a nudge: where
 * tables stand, what the brief asked for, how evenly tables are filled.
 */
export const WEIGHTS = {
  partner: 50,
  wanted: 40,
  family: 8,
  subgroup: 5,
  group: 3,
  side: 1.5,
  sideDefault: 0.5,
  /** A group split over two tables, per pair of guests, scaled by how near the tables are. */
  near: 2,
  kidsOff: 30,
  kidsOn: 20,
  topOff: 20,
  topOn: 20,
  balance: 5,
  zone: 6,
  /** A wish of weight 1 to 10 is worth this per point, per guest or per pair: 10 is as strong as a pair the couple want together. */
  wish: 4,
} as const;

/** Everything a plan is judged on. Guests are those coming; `couple` is the table ids that are the couple's own. */
export interface Plan {
  guests: Map<string, SeatingGuest>;
  tables: SeatingTable[];
  constraints: SeatingConstraint[];
  zones: SeatingZone[];
  brief: SeatingPriorities;
  couple: ReadonlySet<string>;
}

const KID = /^(kid|kids|child|children)$/i;
export const isKid = (guest: SeatingGuest): boolean => guest.tags.some((tag) => KID.test(tag.trim()));

const wantsSides = (brief: SeatingPriorities): "mix" | "keep" | null => {
  const rule = brief.rules.findLast((r) => r.kind === "sides");
  if (rule?.kind === "sides") return rule.mode;
  return brief.emphasis === "mix-sides" ? "mix" : null;
};

/** What two guests sharing a table is worth. */
export function pairAffinity(a: SeatingGuest, b: SeatingGuest, wanted: boolean, brief: SeatingPriorities): number {
  let value = 0;
  if (a.plusOneOf === b.id || b.plusOneOf === a.id) value += WEIGHTS.partner;
  if (wanted) value += WEIGHTS.wanted;
  if (a.familyId && a.familyId === b.familyId) value += WEIGHTS.family * (brief.emphasis === "families-tight" ? 2 : 1);
  if (a.subgroupId && a.subgroupId === b.subgroupId) value += WEIGHTS.subgroup;
  if (a.groupId && a.groupId === b.groupId) value += WEIGHTS.group;
  if ((a.side === "a" || a.side === "b") && (b.side === "a" || b.side === "b")) {
    const same = a.side === b.side;
    const sides = wantsSides(brief);
    value += sides === "keep" ? (same ? WEIGHTS.side : -WEIGHTS.side) : sides === "mix" ? (same ? -WEIGHTS.side : WEIGHTS.side) : same ? WEIGHTS.sideDefault : 0;
  }
  return value;
}

/** A weighted wish, ready to score: `weight` already times the unit. */
interface Wish {
  kind: Extract<SeatingRule, { weight: number }>["kind"];
  guests: Set<string>;
  guestList: string[];
  tables: Set<string>;
  others: string[];
  max: number;
  weight: number;
}

interface Prepared {
  wanted: Set<string>;
  apart: Array<[string, string]>;
  dist: Map<string, number>;
  zoneAt: Map<string, number>;
  /** Group, subgroup and family ids, with their members. */
  clusters: string[][];
  capacity: Map<string, number>;
  top: Set<string>;
  topGuests: Set<string>;
  kidsMode: "with-parents" | "kids-table" | "either" | null;
  near: Map<string, Set<string>>;
  away: Map<string, Set<string>>;
  wishes: Wish[];
}

const prepared = new WeakMap<Plan, Prepared>();
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function prepare(plan: Plan): Prepared {
  const cached = prepared.get(plan);
  if (cached) return cached;
  const wanted = new Set<string>();
  const apart: Array<[string, string]> = [];
  for (const c of plan.constraints) {
    if (c.kind === "together") wanted.add(pairKey(...c.guestIds));
    else apart.push(c.guestIds);
  }
  const far = Math.max(1, ...plan.tables.flatMap((a) => plan.tables.map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
  const dist = new Map<string, number>();
  for (const a of plan.tables) for (const b of plan.tables) dist.set(`${a.id}|${b.id}`, Math.hypot(a.x - b.x, a.y - b.y) / far);
  const zoneAt = new Map<string, number>();
  for (const z of plan.zones) for (const tb of plan.tables) zoneAt.set(`${z.id}|${tb.id}`, Math.hypot(tb.x - (z.x + z.width / 2), tb.y - (z.y + z.height / 2)) / far);
  const byCluster = new Map<string, string[]>();
  for (const guest of plan.guests.values()) {
    for (const key of [guest.groupId && `g:${guest.groupId}`, guest.subgroupId && `s:${guest.subgroupId}`, guest.familyId && `f:${guest.familyId}`]) {
      if (key) byCluster.set(key, [...(byCluster.get(key) ?? []), guest.id]);
    }
  }
  const rule = plan.brief.rules;
  const set = (kind: "nearZone" | "awayFromZone") => {
    const out = new Map<string, Set<string>>();
    for (const r of rule) if (r.kind === kind) out.set(r.zoneId, new Set([...(out.get(r.zoneId) ?? []), ...r.guestIds]));
    return out;
  };
  const kids = rule.findLast((r) => r.kind === "kids");
  const result: Prepared = {
    wanted,
    apart,
    dist,
    zoneAt,
    clusters: [...byCluster.values()].filter((members) => members.length > 1),
    capacity: new Map(plan.tables.map((tb) => [tb.id, tb.capacity])),
    top: new Set([...plan.couple, ...plan.tables.filter((tb) => tb.designation === "top-table").map((tb) => tb.id)]),
    topGuests: new Set(rule.flatMap((r) => (r.kind === "topTable" ? r.guestIds : []))),
    kidsMode: kids?.kind === "kids" ? kids.mode : null,
    near: set("nearZone"),
    away: set("awayFromZone"),
    wishes: rule.flatMap((r): Wish[] =>
      "weight" in r
        ? [{ kind: r.kind, guests: new Set(r.guestIds), guestList: r.guestIds, tables: new Set("tableIds" in r ? r.tableIds : []), others: "otherIds" in r ? r.otherIds : [], max: "max" in r ? r.max : 0, weight: WEIGHTS.wish * r.weight }]
        : [],
    ),
  };
  prepared.set(plan, result);
  return result;
}

/** How near a table is to the nearest of some others, 0 (the same table) to 1. */
const nearest = (p: Prepared, table: string, others: Iterable<string>): number => Math.min(1, ...[...others].map((o) => p.dist.get(`${table}|${o}`) ?? 1));

/** What a wish about where one guest sits is worth with them at this table. */
function guestWish(p: Prepared, w: Wish, table: string): number {
  switch (w.kind) {
    case "onTables": return w.tables.has(table) ? w.weight : -w.weight;
    case "notOnTables": return w.tables.has(table) ? -w.weight : 0;
    case "nearTables": return w.weight * (1 - nearest(p, table, w.tables));
    case "nearTopTable": return p.top.size > 0 ? w.weight * (1 - nearest(p, table, p.top)) : 0;
    case "awayFromTopTable": return p.top.size > 0 ? w.weight * nearest(p, table, p.top) : 0;
    default: return 0;
  }
}

/** What a wish about guests among themselves is worth, valued like the pair terms: per pair, or per guest over a limit. */
function setWish(p: Prepared, w: Wish, tableOf: ReadonlyMap<string, string>): number {
  const seated = w.guestList.filter((id) => tableOf.has(id));
  let total = 0;
  if (w.kind === "sameTable" || w.kind === "spreadOut" || w.kind === "nearEachOther") {
    for (let i = 0; i < seated.length; i++) {
      for (let j = i + 1; j < seated.length; j++) {
        const a = tableOf.get(seated[i]!)!;
        const b = tableOf.get(seated[j]!)!;
        total += w.kind === "sameTable" ? (a === b ? w.weight : 0) : w.kind === "spreadOut" ? (a === b ? -w.weight : 0) : w.weight * (1 - (p.dist.get(`${a}|${b}`) ?? 1));
      }
    }
  } else if (w.kind === "farApart") {
    for (const a of seated) for (const b of w.others) if (tableOf.has(b) && tableOf.get(a) !== tableOf.get(b)) total += w.weight * (p.dist.get(`${tableOf.get(a)}|${tableOf.get(b)}`) ?? 0);
  } else if (w.kind === "maxPerTable") {
    const counts = new Map<string, number>();
    for (const id of seated) counts.set(tableOf.get(id)!, (counts.get(tableOf.get(id)!) ?? 0) + 1);
    for (const n of counts.values()) total -= w.weight * Math.max(0, n - w.max);
  }
  return total;
}

/** One table's share of the score: who is with whom, and the brief's rules for the guests at it. */
export function tableScore(plan: Plan, table: SeatingTable, ids: readonly string[]): number {
  const p = prepare(plan);
  const people = ids.map((id) => plan.guests.get(id)).filter((x): x is SeatingGuest => x !== undefined);
  let value = 0;
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) value += pairAffinity(people[i]!, people[j]!, p.wanted.has(pairKey(people[i]!.id, people[j]!.id)), plan.brief);
  }
  const isTop = p.top.has(table.id);
  for (const guest of people) {
    const kid = isKid(guest);
    if (table.designation === "kids") {
      if (!kid || p.kidsMode === "with-parents") value -= WEIGHTS.kidsOff;
      else if (p.kidsMode === "kids-table") value += WEIGHTS.kidsOn;
    }
    if (isTop) value += p.topGuests.has(guest.id) ? WEIGHTS.topOn : -WEIGHTS.topOff;
    for (const w of p.wishes) if (w.guests.has(guest.id)) value += guestWish(p, w, table.id);
    for (const [zone, zoneIds] of p.near) if (zoneIds.has(guest.id)) value += WEIGHTS.zone * (1 - (p.zoneAt.get(`${zone}|${table.id}`) ?? 1));
    for (const [zone, zoneIds] of p.away) if (zoneIds.has(guest.id)) value += WEIGHTS.zone * (p.zoneAt.get(`${zone}|${table.id}`) ?? 0);
  }
  return value;
}

/** What belongs to no one table: clusters kept close across tables, and how evenly tables are filled. */
export function spread(plan: Plan, at: ReadonlyMap<string, string[]>): number {
  const p = prepare(plan);
  const tableOf = new Map<string, string>();
  for (const [tableId, ids] of at) for (const id of ids) tableOf.set(id, tableId);
  let total = 0;
  for (const members of p.clusters) {
    const counts = new Map<string, number>();
    for (const id of members) {
      const tb = tableOf.get(id);
      if (tb) counts.set(tb, (counts.get(tb) ?? 0) + 1);
    }
    const hosts = [...counts];
    for (let i = 0; i < hosts.length; i++) for (let j = i + 1; j < hosts.length; j++) total += WEIGHTS.near * (1 - (p.dist.get(`${hosts[i]![0]}|${hosts[j]![0]}`) ?? 1)) * Math.min(hosts[i]![1], hosts[j]![1]);
  }
  for (const w of p.wishes) total += setWish(p, w, tableOf);
  const ratios = plan.tables.filter((tb) => tb.capacity > 0).map((tb) => (at.get(tb.id)?.length ?? 0) / tb.capacity);
  if (ratios.length > 0) {
    const mean = ratios.reduce((s, r) => s + r, 0) / ratios.length;
    total -= WEIGHTS.balance * (plan.brief.emphasis === "even-tables" ? 8 : 1) * ratios.reduce((s, r) => s + (r - mean) ** 2, 0);
  }
  return total;
}

/** The plan's score and each table's share of it. `at` is table id to the ids seated there. */
export function score(plan: Plan, at: ReadonlyMap<string, string[]>): { total: number; byTable: Record<string, number> } {
  const byTable: Record<string, number> = {};
  for (const table of plan.tables) byTable[table.id] = tableScore(plan, table, at.get(table.id) ?? []);
  return { total: Object.values(byTable).reduce((sum, v) => sum + v, 0) + spread(plan, at), byTable };
}

/** Hard rules a plan breaks: tables over capacity, and guests kept apart who share a table. */
export function violations(plan: Plan, at: ReadonlyMap<string, string[]>): string[] {
  const p = prepare(plan);
  const out: string[] = [];
  for (const [tableId, ids] of at) if (ids.length > (p.capacity.get(tableId) ?? 0)) out.push(`capacity:${tableId}`);
  const tableOf = new Map<string, string>();
  for (const [tableId, ids] of at) for (const id of ids) tableOf.set(id, tableId);
  for (const [a, b] of p.apart) if (tableOf.has(a) && tableOf.get(a) === tableOf.get(b)) out.push(`apart:${a}:${b}`);
  return out;
}
