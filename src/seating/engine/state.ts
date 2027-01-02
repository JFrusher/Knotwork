import { FAR, NEAR, type Model } from "./compile.js";

/** A plan being worked on, with its score kept up to date move by move. */
export class State {
  /** Person to table index, -1 for no seat. */
  readonly at: Int32Array;
  readonly members: number[][];
  total = 0;
  /** How many people have a seat. */
  seated = 0;
  private readonly limitWho: Int32Array[];
  private readonly limitWhen: Int32Array[];
  private readonly clusterCount: Int32Array[];
  /** A bitmap index: one bit per table a cluster sits at, so scoring need not look at all of them. */
  private readonly clusterTables: Uint32Array[];
  private readonly clustersOf: number[][];
  private readonly limitsOf: number[][];
  private ratioSum = 0;
  private ratioSquares = 0;
  private readonly usable: number;

  constructor(readonly model: Model) {
    const { n, t, limits, clusters, seats } = model;
    this.at = new Int32Array(n).fill(-1);
    this.members = Array.from({ length: t }, () => []);
    this.limitWho = limits.map(() => new Int32Array(t));
    this.limitWhen = limits.map(() => new Int32Array(t));
    this.clusterCount = clusters.map(() => new Int32Array(t));
    this.clusterTables = clusters.map(() => new Uint32Array(Math.ceil(t / 32)));
    this.clustersOf = Array.from({ length: n }, (_, i) => clusters.flatMap((c, k) => (c.member[i] ? [k] : [])));
    this.limitsOf = Array.from({ length: n }, (_, i) => limits.flatMap((l, k) => (l.who[i] || l.when?.[i] ? [k] : [])));
    this.usable = seats.reduce((s, v) => s + (v > 0 ? 1 : 0), 0);
    // A minimum that depends on someone being there costs something even in an empty room.
    for (let k = 0; k < limits.length; k++) for (let j = 0; j < t; j++) this.total -= this.limitCost(k, j);
  }

  /** Whether this person may join this table without breaking a hard rule. */
  fits(i: number, table: number): boolean {
    const { model } = this;
    const here = this.members[table]!;
    if (here.length >= model.seats[table]! || !model.allowed[i * model.t + table]) return false;
    const never = model.never[i]!;
    if (never.size > 0 && here.some((j) => never.has(j))) return false;
    for (const { other, want } of model.apart[i]!) {
      if (this.splits(table, other, want)) return false;
    }
    return this.limitsOf[i]!.every((k) => {
      const l = model.limits[k]!;
      // Someone who only switches the limit on must find the table already within it.
      const active = l.when === null || this.limitWhen[k]![table]! > 0 || l.when[i] === 1;
      return !l.hard || !active || this.limitWho[k]![table]! + l.who[i]! <= l.max;
    });
  }

  /** 1 if someone at `table` is too far from, or too near, the other person. */
  private splits(table: number, other: number, want: "near" | "far"): number {
    const u = this.at[other]!;
    if (table < 0 || u < 0) return 0;
    const d = this.model.dist[table * this.model.t + u]!;
    return (want === "near" ? d > NEAR : u === table || d < FAR) ? 1 : 0;
  }

  /** Moves one person, to -1 to unseat them. Does not check `fits`. */
  move(i: number, to: number): void {
    const from = this.at[i]!;
    if (from === to) return;
    const { model } = this;
    const { n, t, unary, share, dist, gaps } = model;
    let delta = 0;

    if (from >= 0) delta -= unary[i * t + from]!;
    if (to >= 0) delta += unary[i * t + to]!;
    if (from >= 0) for (const j of this.members[from]!) delta -= share[i * n + j]!;
    if (to >= 0) for (const j of this.members[to]!) delta += share[i * n + j]!;
    for (const g of gaps[i]!) {
      const u = this.at[g.other]!;
      if (u < 0) continue;
      if (from >= 0) delta -= g.near * (1 - dist[from * t + u]!) + (from === u ? 0 : g.far * dist[from * t + u]!);
      if (to >= 0) delta += g.near * (1 - dist[to * t + u]!) + (to === u ? 0 : g.far * dist[to * t + u]!);
    }


    for (const k of this.limitsOf[i]!) delta += this.pairCost(k, from, to);
    for (const k of this.clustersOf[i]!) delta -= this.clusterValue(k, from, to);
    if (model.balance !== 0) delta += this.balanceValue() * -1;

    if (from >= 0) {
      const list = this.members[from]!;
      list[list.indexOf(i)] = list[list.length - 1]!;
      list.pop();
      this.count(i, from, -1);
    }
    if (to >= 0) {
      this.members[to]!.push(i);
      this.count(i, to, 1);
    }
    this.at[i] = to;
    this.seated += (to >= 0 ? 1 : 0) - (from >= 0 ? 1 : 0);

    for (const k of this.limitsOf[i]!) delta -= this.pairCost(k, from, to);
    for (const k of this.clustersOf[i]!) delta += this.clusterValue(k, from, to);
    if (model.balance !== 0) delta += this.balanceValue();
    this.total += delta;
  }

  private count(i: number, table: number, by: 1 | -1): void {
    const { model } = this;
    for (const k of this.limitsOf[i]!) {
      const l = model.limits[k]!;
      if (l.who[i]) this.limitWho[k]![table] = this.limitWho[k]![table]! + by;
      if (l.when?.[i]) this.limitWhen[k]![table] = this.limitWhen[k]![table]! + by;
    }
    for (const k of this.clustersOf[i]!) {
      const here = (this.clusterCount[k]![table] = this.clusterCount[k]![table]! + by);
      const word = table >>> 5;
      const bit = 1 << (table & 31);
      const bits = this.clusterTables[k]!;
      bits[word] = here > 0 ? bits[word]! | bit : bits[word]! & ~bit;
    }
    const seats = model.seats[table]!;
    if (seats > 0) {
      const now = this.members[table]!.length / seats;
      const before = (this.members[table]!.length - by) / seats;
      this.ratioSum += now - before;
      this.ratioSquares += now * now - before * before;
    }
  }

  limitCost(k: number, table: number): number {
    const l = this.model.limits[k]!;
    const c = this.limitWho[k]![table]!;
    if (l.weight === 0 || !(l.when ? this.limitWhen[k]![table]! > 0 : c > 0)) return 0;
    return l.weight * (Math.max(0, c - l.max) + Math.max(0, l.min - c));
  }

  private pairCost(k: number, a: number, b: number): number {
    return (a >= 0 ? this.limitCost(k, a) : 0) + (b >= 0 ? this.limitCost(k, b) : 0);
  }

  /** The part of one cluster's value that involves tables a or b; all of it when both are -1. */
  clusterValue(k: number, a: number, b: number): number {
    const { t, dist } = this.model;
    const c = this.clusterCount[k]!;
    const w = this.model.clusters[k]!.weight;
    let total = 0;
    for (const x of [a, b]) {
      if (x < 0 || c[x] === 0) continue;
      const tables = this.clusterTables[k]!;
      // Lowest set bit first, so tables are summed in the same order as a full scan.
      for (let word = 0; word < tables.length; word++) {
        for (let bits = tables[word]!; bits !== 0; bits &= bits - 1) {
          const u = (word << 5) + 31 - Math.clz32(bits & -bits);
          if (u !== x && !(x === b && u === a)) total += w * (1 - dist[x * t + u]!) * Math.min(c[x]!, c[u]!);
        }
      }
    }
    return total;
  }

  balanceValue(): number {
    return this.usable === 0 ? 0 : -this.model.balance * (this.ratioSquares - (this.ratioSum * this.ratioSum) / this.usable);
  }
}
