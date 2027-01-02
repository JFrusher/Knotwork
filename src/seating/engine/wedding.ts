import type { Problem, Rule, Selector } from "./problem.js";

/** What Knotwork's app holds about a wedding's seating. */
export interface WeddingGuest {
  id: string;
  groupId: string | null;
  subgroupId: string | null;
  familyId: string | null;
  plusOneOf: string | null;
  side: string;
  tags: string[];
}
export interface WeddingTable {
  id: string;
  capacity: number;
  x: number;
  y: number;
  designation: string | null;
}
export type WeddingRule =
  | { kind: "topTable"; guestIds: string[] }
  | { kind: "kids"; mode: "with-parents" | "kids-table" | "either" }
  | { kind: "sides"; mode: "mix" | "keep" }
  | { kind: "nearZone" | "awayFromZone"; zoneId: string; guestIds: string[] }
  | { kind: "onTables" | "notOnTables" | "nearTables"; guestIds: string[]; tableIds: string[]; weight: number }
  | { kind: "sameTable" | "spreadOut" | "nearEachOther" | "nearTopTable" | "awayFromTopTable"; guestIds: string[]; weight: number }
  | { kind: "farApart"; guestIds: string[]; otherIds: string[]; weight: number }
  | { kind: "maxPerTable"; guestIds: string[]; max: number; weight: number }
  | { kind: "atLeast"; guestIds: string[]; otherIds: string[]; max: number; weight: number }
  | { kind: "eachFamily"; guestIds: string[]; weight: number }
  | { kind: "nextTo"; guestIds: string[]; weight: number };

export interface WeddingInput {
  guests: Map<string, WeddingGuest>;
  tables: WeddingTable[];
  constraints: Array<{ kind: "together" | "apart"; guestIds: [string, string] }>;
  zones: Array<{ id: string; x: number; y: number; width: number; height: number }>;
  brief: { rules: Array<{ by?: string } & WeddingRule>; emphasis: "families-tight" | "mix-sides" | "even-tables" };
  couple: ReadonlySet<string>;
  frozen?: Record<string, string>;
}

/** What a good wedding plan is worth, term by term: the same numbers as Knotwork's first engine. */
export const WEIGHTS = { partner: 50, wanted: 40, family: 8, subgroup: 5, group: 3, side: 1.5, sideDefault: 0.5, near: 2, kidsOff: 30, kidsOn: 20, top: 20, balance: 5, zone: 6, wish: 4 } as const;

const KID = /^(kid|kids|child|children)$/i;

/**
 * One thing the couple asked for, about some of their guests, as one rule. Null
 * for their answers about kids and sides, and for a zone that has gone.
 */
export function wishRule(input: Pick<WeddingInput, "guests" | "tables" | "zones">, r: WeddingRule): Rule | null {
  if (r.kind === "kids" || r.kind === "sides") return null;
  const known = (ids: string[]) => ids.filter((id) => input.guests.has(id));
  const who: Selector = { ids: known(r.guestIds) };
  const top: Selector = { tag: "top" };
  if (r.kind === "topTable") return { type: "seat", who, at: top, weight: WEIGHTS.top, label: "top table" };
  if (!("weight" in r)) {
    return input.zones.some((z) => z.id === r.zoneId) ? { type: "distance", who, to: { place: r.zoneId }, want: r.kind === "nearZone" ? "near" : "far", weight: WEIGHTS.zone, label: "zones" } : null;
  }
  const weight = WEIGHTS.wish * r.weight;
  const at: Selector = { ids: "tableIds" in r ? r.tableIds.filter((id) => input.tables.some((t) => t.id === id)) : [] };
  const label = `wish: ${r.kind}`;
  switch (r.kind) {
    case "onTables": return { type: "seat", who, at, weight, otherwise: -weight, label };
    case "notOnTables": return { type: "seat", who, at, weight: -weight, label };
    case "nearTables": return { type: "distance", who, to: { tables: at }, want: "near", weight, label };
    case "nearTopTable": return { type: "distance", who, to: { tables: top }, want: "near", weight, label };
    case "awayFromTopTable": return { type: "distance", who, to: { tables: top }, want: "far", weight, label };
    case "nextTo":
    case "sameTable": return { type: "share", who, weight, label };
    case "spreadOut": return { type: "share", who, weight: -weight, label };
    case "nearEachOther": return { type: "gap", who, want: "near", weight, label };
    case "farApart": return { type: "gap", who, with: { ids: known(r.otherIds) }, want: "far", weight, label };
    case "maxPerTable": return { type: "limit", who, max: r.max, weight, label };
    case "atLeast": return { type: "limit", who, when: { ids: known(r.otherIds) }, min: r.max, weight, label };
    case "eachFamily": return { type: "share", who: { not: who }, same: "family", weight, label };
  }
}

/** A wedding, said in the standard's rules. Guests or tables the wedding no longer has are left out. */
export function fromWedding(input: WeddingInput): Problem {
  const guests = [...input.guests.values()];
  const known = (ids: string[]) => [...new Set(ids)].filter((id) => input.guests.has(id));
  const tableIds = new Set(input.tables.map((t) => t.id));
  const people: Problem["people"] = guests.map((g) => ({
    id: g.id,
    attrs: Object.fromEntries(Object.entries({ group: g.groupId, subgroup: g.subgroupId, family: g.familyId, side: g.side === "a" || g.side === "b" ? g.side : null }).filter((e): e is [string, string] => !!e[1])),
    tags: g.tags.some((tag) => KID.test(tag.trim())) ? ["kid"] : [],
  }));
  const tables: Problem["tables"] = input.tables.map((t) => ({
    id: t.id,
    seats: t.capacity,
    x: t.x,
    y: t.y,
    tags: [...(t.designation === "kids" ? ["kids"] : []), ...(t.designation === "top-table" || input.couple.has(t.id) ? ["top"] : [])],
  }));
  const rules: Rule[] = [];
  const pairs = new Set<string>();
  const pair = (a: string, b: string, weight: number | "never", label: string) => {
    const key = `${label}|${a < b ? `${a}|${b}` : `${b}|${a}`}`;
    if (a === b || pairs.has(key) || !input.guests.has(a) || !input.guests.has(b)) return;
    pairs.add(key);
    rules.push({ type: "share", who: { ids: [a] }, with: { ids: [b] }, weight, label });
  };

  for (const g of guests) if (g.plusOneOf) pair(g.id, g.plusOneOf, WEIGHTS.partner, "partner");
  for (const c of input.constraints) pair(...c.guestIds, c.kind === "together" ? WEIGHTS.wanted : "never", c.kind);
  const { emphasis } = input.brief;
  rules.push({ type: "share", who: "all", same: "family", weight: WEIGHTS.family * (emphasis === "families-tight" ? 2 : 1), label: "family" });
  rules.push({ type: "share", who: "all", same: "subgroup", weight: WEIGHTS.subgroup, label: "subgroup" });
  rules.push({ type: "share", who: "all", same: "group", weight: WEIGHTS.group, label: "group" });
  for (const by of ["group", "subgroup", "family"]) rules.push({ type: "cluster", by, weight: WEIGHTS.near, label: "kept close" });

  const last = <K extends WeddingRule["kind"]>(kind: K) => input.brief.rules.findLast((r) => r.kind === kind) as Extract<WeddingRule, { kind: K }> | undefined;
  const sides = last("sides")?.mode ?? (emphasis === "mix-sides" ? "mix" : null);
  if (sides) {
    const sign = sides === "keep" ? 1 : -1;
    rules.push({ type: "share", who: "all", same: "side", weight: sign * WEIGHTS.side, label: "sides" });
    rules.push({ type: "share", who: "all", differ: "side", weight: -sign * WEIGHTS.side, label: "sides" });
  } else rules.push({ type: "share", who: "all", same: "side", weight: WEIGHTS.sideDefault, label: "sides" });

  const kids = last("kids")?.mode;
  const kid: Selector = { tag: "kid" };
  const kidsTable: Selector = { tag: "kids" };
  rules.push({ type: "seat", who: kids === "with-parents" ? "all" : { not: kid }, at: kidsTable, weight: -WEIGHTS.kidsOff, label: "kids table" });
  if (kids === "kids-table") rules.push({ type: "seat", who: kid, at: kidsTable, weight: WEIGHTS.kidsOn, label: "kids table" });

  const topGuests: Selector = { ids: known(input.brief.rules.flatMap((r) => (r.kind === "topTable" ? r.guestIds : []))) };
  const top: Selector = { tag: "top" };
  rules.push({ type: "seat", who: topGuests, at: top, weight: WEIGHTS.top, label: "top table" });
  rules.push({ type: "seat", who: { not: topGuests }, at: top, weight: -WEIGHTS.top, label: "top table" });

  for (const zone of input.zones) {
    for (const want of ["near", "far"] as const) {
      const ids = known(input.brief.rules.flatMap((r) => (r.kind === (want === "near" ? "nearZone" : "awayFromZone") && r.zoneId === zone.id ? r.guestIds : [])));
      if (ids.length) rules.push({ type: "distance", who: { ids }, to: { place: zone.id }, want, weight: WEIGHTS.zone, label: "zones" });
    }
  }

  for (const r of input.brief.rules) if ("weight" in r) rules.push(wishRule(input, r)!);
  rules.push({ type: "balance", weight: WEIGHTS.balance * (emphasis === "even-tables" ? 8 : 1), label: "even tables" });

  const places = input.zones.map((z) => ({ id: z.id, x: z.x + z.width / 2, y: z.y + z.height / 2 }));
  const fixed = Object.fromEntries(Object.entries(input.frozen ?? {}).filter(([id, table]) => input.guests.has(id) && tableIds.has(table)));
  return { version: 1, people, tables, places, rules, fixed };
}
