import type { Problem, Rule, Selector } from "./problem.js";

export interface Limit {
  who: Uint8Array;
  when: Uint8Array | null;
  max: number;
  min: number;
  /** Penalty per person over max or under min. 0 for a hard limit. */
  weight: number;
  hard: boolean;
  rule: number;
}

/** How far apart two tables may be to count as near, and must be to count as far. */
export const NEAR = 1 / 3;
export const FAR = 1 / 2;

export interface Cluster {
  member: Uint8Array;
  weight: number;
  rule: number;
}

/** One rule's share of a matrix, kept so a score can be split by rule. */
export interface Term {
  rule: number;
  i: number;
  j: number;
  value: number;
}

/** A problem as numbers: people and tables are indices. */
export interface Model {
  problem: Problem;
  n: number;
  t: number;
  seats: Int32Array;
  /** Table to table distance, 1 being the two furthest apart. */
  dist: Float64Array;
  /** Person by table: what sitting there is worth. */
  unary: Float64Array;
  /** Person by person: what sharing a table is worth. */
  share: Float64Array;
  /** Person to the people whose distance from them counts. */
  gaps: Array<Array<{ other: number; near: number; far: number }>>;
  limits: Limit[];
  clusters: Cluster[];
  balance: number;
  never: Array<Set<number>>;
  /** Person to the people whose table must be near to theirs, or far from it. */
  apart: Array<Array<{ other: number; want: "near" | "far" }>>;
  /** Pairs who want, or refuse, neighbouring seats. A must is a large number either way. */
  next: Array<{ rule: number; i: number; j: number; value: number }>;
  allowed: Uint8Array;
  /** People who must move together, fixed ones excluded. */
  units: number[][];
  fixed: Int32Array;
  terms: { unary: Term[]; share: Term[]; gap: Array<Term & { want: "near" | "far" }> };
}

const fail = (message: string): never => {
  throw new Error(`seating problem: ${message}`);
};

function indexOf(items: ReadonlyArray<{ id: string }>, what: string): Map<string, number> {
  const out = new Map<string, number>();
  items.forEach((item, i) => {
    if (typeof item.id !== "string" || item.id === "") fail(`${what} ${i} has no id`);
    if (out.has(item.id)) fail(`two ${what}s have the id "${item.id}"`);
    out.set(item.id, i);
  });
  return out;
}

type Item = { id: string; tags?: string[]; attrs?: Record<string, string> };

function select(items: Item[], ids: Map<string, number>, selector: Selector, where: string): Uint8Array {
  const out = new Uint8Array(items.length);
  if (selector === "all") return out.fill(1);
  if (!selector || typeof selector !== "object") fail(`${where} has no selector`);
  if ("ids" in selector) {
    for (const id of selector.ids) out[ids.get(id) ?? fail(`${where} names "${id}", which does not exist`)] = 1;
  } else if ("tag" in selector) {
    items.forEach((x, i) => (out[i] = x.tags?.includes(selector.tag) ? 1 : 0));
  } else if ("attr" in selector) {
    items.forEach((x, i) => {
      const value = x.attrs?.[selector.attr];
      out[i] = value !== undefined && (!selector.in || selector.in.includes(value)) ? 1 : 0;
    });
  } else if ("not" in selector) {
    return select(items, ids, selector.not, where).map((v) => 1 - v);
  } else if ("any" in selector) {
    for (const s of selector.any) select(items, ids, s, where).forEach((v, i) => (out[i] = out[i]! | v));
  } else if ("every" in selector) {
    out.fill(1);
    for (const s of selector.every) select(items, ids, s, where).forEach((v, i) => (out[i] = out[i]! & v));
  } else fail(`${where} has a selector of no known kind`);
  return out;
}

/** The fields each rule may have; a misspelt one would otherwise change what the rule means. */
const FIELDS: Record<Rule["type"], string[]> = {
  share: ["who", "with", "same", "differ", "weight"],
  seat: ["who", "at", "weight", "otherwise"],
  distance: ["who", "to", "want", "weight"],
  gap: ["who", "with", "want", "weight"],
  next: ["who", "with", "weight"],
  cluster: ["by", "weight"],
  limit: ["who", "max", "min", "when", "weight"],
  balance: ["weight"],
};

const number = (value: unknown, where: string): number => (typeof value === "number" && Number.isFinite(value) ? value : fail(`${where} must be a number`));

/** A must that cannot be refused seat by seat is instead worth more than any set of wishes. */
export const MUST = 10_000;

/** What a next-to weight is worth to sharing a table. Half for a refusal, so that "sit with, not next to" still holds. */
export const pull = (weight: number) => (weight > 0 ? weight : weight / 2);

/** Checks a problem and turns it into numbers. Throws on a rule it does not understand. */
export function compile(problem: Problem): Model {
  if (problem.version !== 1) fail("version must be 1");
  const { people, tables, places = [], rules } = problem;
  if (!Array.isArray(people) || !Array.isArray(tables) || !Array.isArray(rules)) fail("people, tables and rules must be lists");
  const pid = indexOf(people, "person");
  const tid = indexOf(tables, "table");
  const placeId = indexOf(places, "place");
  const n = people.length;
  const t = tables.length;
  const seats = Int32Array.from(tables, (tb) => (Number.isInteger(tb.seats) && tb.seats >= 0 ? tb.seats : fail(`table "${tb.id}" needs a whole number of seats`)));
  for (const at of [...tables, ...places]) {
    number(at.x, `"${at.id}" x`);
    number(at.y, `"${at.id}" y`);
  }

  let widest = 0;
  for (const a of tables) for (const b of tables) widest = Math.max(widest, Math.hypot(a.x - b.x, a.y - b.y));
  const span = widest || 1;
  const dist = new Float64Array(t * t);
  tables.forEach((a, i) => tables.forEach((b, j) => (dist[i * t + j] = Math.hypot(a.x - b.x, a.y - b.y) / span)));

  const unary = new Float64Array(n * t);
  const share = new Float64Array(n * n);
  const gaps = Array.from({ length: n }, () => new Map<number, { other: number; near: number; far: number }>());
  const limits: Limit[] = [];
  const clusters: Cluster[] = [];
  const never = Array.from({ length: n }, () => new Set<number>());
  const allowed = new Uint8Array(n * t).fill(1);
  const apart: Model["apart"] = Array.from({ length: n }, () => []);
  const next: Model["next"] = [];
  const terms: Model["terms"] = { unary: [], share: [], gap: [] };
  const parent = Array.from({ length: n }, (_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
  let balance = 0;

  const who = (s: Selector, where: string) => select(people, pid, s, where);
  const at = (s: Selector, where: string) => select(tables, tid, s, where);

  /** Each unordered pair of different people with one in `a` and the other in `b`, once. */
  const pairs = (a: Uint8Array, b: Uint8Array, each: (i: number, j: number) => void) => {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if ((a[i] && b[j]) || (a[j] && b[i])) each(i, j);
  };
  const addUnary = (rule: number, i: number, j: number, value: number) => {
    if (value === 0) return;
    unary[i * t + j] = unary[i * t + j]! + value;
    terms.unary.push({ rule, i, j, value });
  };

  /** Keeps someone from a table. */
  const forbid = (i: number, j: number) => {
    allowed[i * t + j] = 0;
  };

  rules.forEach((rule: Rule, r) => {
    const where = `rule ${r} (${rule.type}${rule.label ? `, ${rule.label}` : ""})`;
    const fields = FIELDS[rule.type] ?? fail(`rule ${r} has no known type`);
    for (const key of Object.keys(rule)) if (key !== "type" && key !== "label" && !fields.includes(key)) fail(`${where} has an unknown field "${key}"`);
    if ("want" in rule && rule.want !== "near" && rule.want !== "far") fail(`${where} want must be "near" or "far"`);
    if (rule.type === "seat" && rule.otherwise !== undefined) number(rule.otherwise, `${where} otherwise`);
    if (rule.type === "limit") {
      for (const key of ["max", "min"] as const) if (rule[key] !== undefined && !(Number.isInteger(rule[key]) && rule[key] >= 0)) fail(`${where} ${key} must be a whole number, 0 or more`);
    }
    switch (rule.type) {
      case "share": {
        const a = who(rule.who, where);
        const b = rule.with ? who(rule.with, where) : a;
        pairs(a, b, (i, j) => {
          const x = people[i]!.attrs;
          const y = people[j]!.attrs;
          if (rule.same && (x?.[rule.same] === undefined || x[rule.same] !== y?.[rule.same])) return;
          if (rule.differ && (x?.[rule.differ] === undefined || y?.[rule.differ] === undefined || x[rule.differ] === y[rule.differ])) return;
          if (rule.weight === "always") parent[root(i)] = root(j);
          else if (rule.weight === "never") {
            never[i]!.add(j);
            never[j]!.add(i);
          } else {
            const w = number(rule.weight, `${where} weight`);
            share[i * n + j] = share[i * n + j]! + w;
            share[j * n + i] = share[j * n + i]! + w;
            terms.share.push({ rule: r, i, j, value: w });
          }
        });
        break;
      }
      case "seat": {
        const a = who(rule.who, where);
        const b = at(rule.at, where);
        for (let i = 0; i < n; i++) {
          if (!a[i]) continue;
          for (let j = 0; j < t; j++) {
            if (rule.weight === "only" || rule.weight === "never") {
              if ((rule.weight === "only") !== Boolean(b[j])) forbid(i, j);
            }
            else addUnary(r, i, j, b[j] ? number(rule.weight, `${where} weight`) : (rule.otherwise ?? 0));
          }
        }
        break;
      }
      case "distance": {
        const a = who(rule.who, where);
        const w = rule.weight === "must" ? 0 : number(rule.weight, `${where} weight`);
        let away: (j: number) => number;
        if ("place" in rule.to) {
          const place = places[placeId.get(rule.to.place) ?? fail(`${where} names place "${rule.to.place}", which does not exist`)]!;
          away = (j) => Math.hypot(tables[j]!.x - place.x, tables[j]!.y - place.y) / span;
        } else {
          const targets = at(rule.to.tables, where);
          if (!targets.includes(1)) break;
          away = (j) => Math.min(1, ...[...targets.keys()].filter((k) => targets[k]).map((k) => dist[j * t + k]!));
        }
        if (rule.weight === "must") {
          for (let i = 0; i < n; i++) if (a[i]) for (let j = 0; j < t; j++) if (rule.want === "near" ? away(j) > NEAR : away(j) < FAR) forbid(i, j);
          break;
        }
        for (let i = 0; i < n; i++) if (a[i]) for (let j = 0; j < t; j++) addUnary(r, i, j, w * (rule.want === "near" ? 1 - away(j) : away(j)));
        break;
      }
      case "gap": {
        const a = who(rule.who, where);
        const b = rule.with ? who(rule.with, where) : a;
        if (rule.weight === "must") {
          pairs(a, b, (i, j) => {
            apart[i]!.push({ other: j, want: rule.want });
            apart[j]!.push({ other: i, want: rule.want });
          });
          break;
        }
        const w = number(rule.weight, `${where} weight`);
        pairs(a, b, (i, j) => {
          for (const [x, y] of [[i, j], [j, i]] as const) {
            const g = gaps[x]!.get(y) ?? { other: y, near: 0, far: 0 };
            g[rule.want] += w;
            gaps[x]!.set(y, g);
          }
          terms.gap.push({ rule: r, i, j, value: w, want: rule.want });
        });
        break;
      }
      case "next": {
        const a = who(rule.who, where);
        const weight = rule.weight === "always" ? MUST : rule.weight === "never" ? -MUST : number(rule.weight, `${where} weight`);
        pairs(a, rule.with ? who(rule.with, where) : a, (i, j) => {
          next.push({ rule: r, i, j, value: weight });
          // The search knows tables, not seats, so it is nudged: together to sit beside, apart to avoid it.
          const value = pull(weight);
          share[i * n + j] = share[i * n + j]! + value;
          share[j * n + i] = share[j * n + i]! + value;
          terms.share.push({ rule: r, i, j, value });
        });
        break;
      }
      case "cluster": {
        const byValue = new Map<string, number[]>();
        people.forEach((p, i) => {
          const value = p.attrs?.[rule.by];
          if (value !== undefined) byValue.set(value, [...(byValue.get(value) ?? []), i]);
        });
        const w = number(rule.weight, `${where} weight`);
        for (const members of byValue.values()) {
          if (members.length < 2) continue;
          const member = new Uint8Array(n);
          for (const i of members) member[i] = 1;
          clusters.push({ member, weight: w, rule: r });
        }
        break;
      }
      case "limit": {
        const hard = rule.weight === "hard";
        if (rule.max === undefined && rule.min === undefined) fail(`${where} needs max or min`);
        limits.push({
          who: who(rule.who, where),
          when: rule.when ? who(rule.when, where) : null,
          max: rule.max ?? Number.POSITIVE_INFINITY,
          min: rule.min ?? 0,
          // A minimum cannot be kept move by move, so a hard one is scored as a must.
          weight: hard ? (rule.min !== undefined ? MUST : 0) : number(rule.weight, `${where} weight`),
          hard: hard && rule.max !== undefined,
          rule: r,
        });
        break;
      }
      case "balance":
        balance += number(rule.weight, `${where} weight`);
        break;
      default:
        fail(`rule ${r} has no known type`);
    }
  });

  const fixed = new Int32Array(n).fill(-1);
  for (const [person, table] of Object.entries(problem.fixed ?? {})) {
    fixed[pid.get(person) ?? fail(`fixed names person "${person}", who does not exist`)] = tid.get(table) ?? fail(`fixed names table "${table}", which does not exist`);
  }
  const byRoot = new Map<number, number[]>();
  for (let i = 0; i < n; i++) if (fixed[i] === -1) byRoot.set(root(i), [...(byRoot.get(root(i)) ?? []), i]);
  // Someone who must sit with a fixed person may only sit at that table.
  for (let i = 0; i < n; i++) {
    if (fixed[i] === -1) continue;
    for (const k of byRoot.get(root(i)) ?? []) for (let j = 0; j < t; j++) if (j !== fixed[i]) allowed[k * t + j] = 0;
  }

  return { problem, n, t, seats, dist, unary, share, gaps: gaps.map((g) => [...g.values()]), limits, clusters, balance, never, apart, next, allowed, units: [...byRoot.values()], fixed, terms };
}
