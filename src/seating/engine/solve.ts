import { check } from "./check.js";
import { compile, type Model, pull } from "./compile.js";
import type { Problem } from "./problem.js";
import { rng } from "./rng.js";
import { State } from "./state.js";
import { breakdown, reasons, whyUnseated } from "./explain.js";
import { neighbours, seatOrder } from "./order.js";

export interface Options {
  seed?: number;
  /** Moves to try. The same problem, seed and count give the same plan. */
  iterations?: number;
  /** Annealing temperatures, start and end, in score points. */
  hot?: number;
  cold?: number;
  /** A plan to start from, person id to table id, so that few people move. Anyone or any table since gone is ignored. */
  from?: Record<string, string>;
}

/** What staying at the same table is worth while searching from a plan. Without it whole tables swap places for nothing. */
// On the example wedding 4 scores what 2 did and moves 23 guests, not 31; 8 moves nobody already seated.
const STAY = 4;

export interface Result {
  /** Person id to table id, for everyone who has a seat. */
  assignment: Record<string, string>;
  /** Table id to the people at it, in order round the table. */
  seats: Record<string, string[]>;
  unseated: Array<{ id: string; reason: string }>;
  score: number;
  /** Rule label (or type) to what it added to the score. */
  byRule: Record<string, number>;
  /** Person id to why they sit where they do. */
  why: Record<string, string>;
  /** Which of the problem's rules are musts that this plan does not keep, by position. */
  broken: number[];
}

/** Takes a unit off wherever it is, then puts it on `table` if every member fits; otherwise puts it back. */
function place(state: State, unit: number[], table: number): boolean {
  const from = state.at[unit[0]!]!;
  for (const i of unit) state.move(i, -1);
  for (let k = 0; k < unit.length; k++) {
    if (!state.fits(unit[k]!, table)) {
      for (let m = 0; m < k; m++) state.move(unit[m]!, -1);
      for (const i of unit) state.move(i, from);
      return false;
    }
    state.move(unit[k]!, table);
  }
  return true;
}

/** Seats a unit at the table where it adds most. */
function seatBest(state: State, unit: number[]): void {
  let best = -1;
  let value = Number.NEGATIVE_INFINITY;
  for (let j = 0; j < state.model.t; j++) {
    if (!place(state, unit, j)) continue;
    if (state.total > value) [best, value] = [j, state.total];
    for (const i of unit) state.move(i, -1);
  }
  if (best >= 0) place(state, unit, best);
}

/** A first plan: those in `from` where they were, then the hardest to place first, each where it adds most. */
export function construct(model: Model, from?: Int32Array): State {
  const state = new State(model);
  for (let i = 0; i < model.n; i++) if (model.fixed[i]! >= 0) state.move(i, model.fixed[i]!);
  const ties = (i: number) => {
    let total = model.never[i]!.size * 100;
    for (let j = 0; j < model.n; j++) total += Math.abs(model.share[i * model.n + j]!);
    return total;
  };
  const weight = new Map(model.units.map((u) => [u, u.reduce((s, i) => s + ties(i), 0)]));
  // A group goes back to its table only if it was all at one and still fits.
  if (from) for (const unit of model.units) if (from[unit[0]!]! >= 0 && unit.every((i) => from[i] === from[unit[0]!])) place(state, unit, from[unit[0]!]!);
  for (const unit of [...model.units].sort((a, b) => b.length - a.length || weight.get(b)! - weight.get(a)!)) if (state.at[unit[0]!]! < 0) seatBest(state, unit);
  return state;
}

export interface Progress {
  iteration: number;
  iterations: number;
  score: number;
  best: number;
  /** Person index to table index in the best plan so far. */
  at: Int32Array;
}

/**
 * Simulated annealing from the constructed plan: swaps, moves, whole-table
 * swaps and block moves, taking a worse plan now and then while it is "hot" so
 * as to climb out of dead ends. Yields about `steps` times so a caller can
 * show progress; returns the best plan seen.
 */
export function* anneal(state: State, options: Options = {}, steps = 50): Generator<Progress, Int32Array> {
  const { model } = state;
  const units = model.units;
  // Small rooms need more moves a person: at 2000 each, a 16-guest room was left short of its best plan.
  const iterations = options.iterations ?? Math.min(2_000_000, Math.max(200_000, 2000 * model.n));
  const rand = rng(options.seed ?? 1);
  const pick = (n: number) => Math.floor(rand() * n);
  const unitOf = new Int32Array(model.n).fill(-1);
  units.forEach((u, k) => u.forEach((i) => (unitOf[i] = k)));
  const clusterMembers = model.clusters.map((c) => [...c.member.keys()].filter((i) => c.member[i] && unitOf[i]! >= 0));

  let best = state.at.slice();
  let bestScore = state.total;
  let bestSeated = state.seated;
  if (units.length === 0 || model.t < 2) return best;

  // Starting from a plan, the search runs cooler so as not to shake it apart.
  const { hot = options.from ? 3 : 20, cold = 0.05 } = options;
  const every = Math.max(1, Math.floor(iterations / steps));
  const moved: number[] = [];
  const was: number[] = [];
  const lift = (i: number) => {
    moved.push(i);
    was.push(state.at[i]!);
    state.move(i, -1);
  };
  const drop = (i: number, table: number) => {
    if (!state.fits(i, table)) return false;
    state.move(i, table);
    return true;
  };
  const undo = () => {
    for (const i of moved) state.move(i, -1);
    for (let k = moved.length - 1; k >= 0; k--) state.move(moved[k]!, was[k]!);
  };

  /** Exchanges two sets of people between their tables, or says it cannot. */
  const exchange = (a: number[], ta: number, b: number[], tb: number) => {
    for (const i of a) lift(i);
    for (const i of b) lift(i);
    return a.every((i) => drop(i, tb)) && b.every((i) => drop(i, ta));
  };

  for (let it = 0; it < iterations; it++) {
    const temperature = hot * (cold / hot) ** (it / iterations);
    moved.length = 0;
    was.length = 0;
    const before = state.total;
    const kind = rand();
    let ok = false;
    const u = units[pick(units.length)]!;
    const from = state.at[u[0]!]!;
    if (from < 0) {
      // Someone without a seat: give them one wherever there is room.
      // If they do not fit, move a few people out of the way and find those people somewhere else.
      const to = pick(model.t);
      for (const i of u) { moved.push(i); was.push(-1); }
      ok = u.every((i) => drop(i, to));
      if (!ok) {
        undo();
        moved.length = was.length = 0;
        const out = state.members[to]!.filter((i) => unitOf[i]! >= 0 && units[unitOf[i]!]!.length === 1 && rand() < 0.3);
        for (const i of out) lift(i);
        for (const i of u) { moved.push(i); was.push(-1); }
        ok = u.every((i) => drop(i, to)) && out.every((i) => [0, 1, 2, 3, 4, 5].some(() => drop(i, pick(model.t))));
      }
    } else if (kind < 0.45) {
      const v = units[pick(units.length)]!;
      const to = state.at[v[0]!]!;
      if (to >= 0 && to !== from) ok = exchange(u, from, v, to);
    } else if (kind < 0.75) {
      const to = pick(model.t);
      if (to !== from) ok = exchange(u, from, [], to);
    } else if (kind < 0.95 && clusterMembers.length > 0) {
      // A household or group block: everyone of one cluster at one table trades places with as many others.
      const members = clusterMembers[pick(clusterMembers.length)]!;
      const anchor = members[pick(members.length)];
      const a = anchor === undefined ? -1 : state.at[anchor]!;
      const to = pick(model.t);
      if (a >= 0 && to !== a) {
        const block = members.filter((i) => state.at[i] === a && units[unitOf[i]!]!.length === 1);
        const spare = model.seats[to]! - state.members[to]!.length;
        const others = state.members[to]!.filter((i) => unitOf[i]! >= 0 && units[unitOf[i]!]!.length === 1);
        const back: number[] = [];
        while (back.length < block.length - spare && others.length > 0) back.push(others.splice(pick(others.length), 1)[0]!);
        if (block.length > 1) ok = exchange(block, a, back, to);
      }
    } else {
      // Everyone at two tables changes places, which matters where the tables stand.
      const to = pick(model.t);
      const a = state.members[from]!.filter((i) => unitOf[i]! >= 0);
      const b = state.members[to]!.filter((i) => unitOf[i]! >= 0);
      if (to !== from) ok = exchange(a, from, b, to);
    }

    const delta = state.total - before;
    // Giving someone a seat is kept whatever it does to the score.
    if (!ok || (from >= 0 && delta < 0 && rand() >= Math.exp(delta / temperature))) undo();
    else if (state.seated > bestSeated || (state.seated === bestSeated && state.total > bestScore + 1e-9)) {
      best = state.at.slice();
      bestScore = state.total;
      bestSeated = state.seated;
    }
    if ((it + 1) % every === 0) yield { iteration: it + 1, iterations, score: state.total, best: bestScore, at: best };
  }
  return best;
}

/** A plan given as person id to table id, as person index to table index. `strict` throws on a name that is not there. */
function indices(problem: Problem, assignment: Record<string, string>, strict: boolean): Int32Array {
  const at = new Int32Array(problem.people.length).fill(-1);
  const pid = new Map(problem.people.map((p, i) => [p.id, i]));
  const tid = new Map(problem.tables.map((t, i) => [t.id, i]));
  for (const [person, table] of Object.entries(assignment)) {
    const i = pid.get(person);
    const j = tid.get(table);
    if (i !== undefined && j !== undefined) at[i] = j;
    else if (strict) throw new Error(`seating problem: no such person or table: ${person}, ${table}`);
  }
  return at;
}

/** The whole search. Musts are never broken: someone they cannot be kept for is left without a seat. */
export function* search(problem: Problem, options: Options = {}, steps = 50): Generator<Progress, Int32Array> {
  // An old plan may name people who have since cancelled, or tables that have gone.
  const from = options.from && indices(problem, options.from, false);
  // The bonus steers the search only: `report` compiles the problem afresh, so it never reaches a score.
  const model = compile(problem);
  from?.forEach((table, i) => table >= 0 && (model.unary[i * model.t + table] = model.unary[i * model.t + table]! + STAY));
  return yield* anneal(construct(model, from), options, steps);
}

/** The result for a plan given as person index to table index. */
export function report(model: Model, at: Int32Array): Result {
  const state = new State(model);
  at.forEach((table, i) => table >= 0 && state.move(i, table));
  const { people, tables } = model.problem;
  const assignment: Record<string, string> = {};
  const unseated: Result["unseated"] = [];
  people.forEach((p, i) => {
    if (at[i]! >= 0) assignment[p.id] = tables[at[i]!]!.id;
    else unseated.push({ id: p.id, reason: whyUnseated(state, i) });
  });
  const byRule = breakdown(state);
  const order = seatOrder(state);
  // A next-to wish only counts when the two really are neighbours; sharing the table was scored on the way.
  let score = state.total;
  for (const { rule, i, j, value } of model.next) {
    const table = at[i]!;
    const together = table >= 0 && at[j] === table;
    const beside = together && neighbours(order[table]!, i, j);
    const counted = together ? pull(value) : 0;
    const real = beside ? value : 0;
    if (real === counted) continue;
    const name = model.problem.rules[rule]!.label ?? "next";
    byRule[name] = (byRule[name] ?? 0) + real - counted;
    score += real - counted;
  }
  const seats = Object.fromEntries(tables.map((t, j) => [t.id, order[j]!.map((i) => people[i]!.id)]));
  const result: Result = { assignment, seats, unseated, score, byRule, why: reasons(state), broken: [] };
  result.broken = model.problem.rules.flatMap((rule, r) => {
    // Every must is written as a word ("always", "never", "only", "must", "hard"), every wish as a number.
    if (!("weight" in rule) || typeof rule.weight !== "string") return [];
    const got = check(model.problem, result, rule);
    return got.met < got.total ? [r] : [];
  });
  return result;
}

/** Fewer people standing, then fewer musts broken, then the higher score. Negative if `a` is the better plan. */
export function compare(a: Result, b: Result): number {
  return a.unseated.length - b.unseated.length || a.broken.length - b.broken.length || b.score - a.score;
}

/** Seat everyone there is a chair for and a table their musts allow. */
export function solve(problem: Problem, options: Options = {}): Result {
  const run = search(problem, options);
  let step = run.next();
  while (!step.done) step = run.next();
  return report(compile(problem), step.value);
}

/** Scores a plan made elsewhere. Throws if it names someone or something that is not there. */
export function evaluate(problem: Problem, assignment: Record<string, string>): Result {
  return report(compile(problem), indices(problem, assignment, true));
}
