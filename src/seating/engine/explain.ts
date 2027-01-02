import type { State } from "./state.js";

const label = (state: State, rule: number) => state.model.problem.rules[rule]!.label ?? state.model.problem.rules[rule]!.type;

/** The score split by rule label: the parts add up to the total. */
export function breakdown(state: State): Record<string, number> {
  const { model, at } = state;
  const out: Record<string, number> = {};
  const add = (rule: number, value: number) => {
    if (value !== 0) out[label(state, rule)] = (out[label(state, rule)] ?? 0) + value;
  };
  for (const { rule, i, j, value } of model.terms.unary) if (at[i] === j) add(rule, value);
  for (const { rule, i, j, value } of model.terms.share) if (at[i]! >= 0 && at[i] === at[j]) add(rule, value);
  for (const { rule, i, j, value, want } of model.terms.gap) {
    const a = at[i]!;
    const b = at[j]!;
    if (a < 0 || b < 0) continue;
    const d = model.dist[a * model.t + b]!;
    add(rule, want === "near" ? value * (1 - d) : a === b ? 0 : value * d);
  }
  model.limits.forEach((l, k) => {
    for (let j = 0; j < model.t; j++) add(l.rule, -state.limitCost(k, j));
  });
  model.clusters.forEach((c, k) => {
    // Each pair of tables is seen from both ends by the loop below, so halve it.
    let total = 0;
    for (let j = 0; j < model.t; j++) total += state.clusterValue(k, j, -1);
    add(c.rule, total / 2);
  });
  const balance = model.problem.rules.findIndex((r) => r.type === "balance");
  if (balance >= 0) add(balance, state.balanceValue());
  return out;
}

/** The strongest tie each seated person has at their table. */
export function reasons(state: State): Record<string, string> {
  const { model, at } = state;
  const best = new Map<number, { value: number; rule: number; other: number }>();
  for (const { rule, i, j, value } of model.terms.share) {
    if (value <= 0 || at[i]! < 0 || at[i] !== at[j]) continue;
    for (const [a, b] of [[i, j], [j, i]] as const) if (value > (best.get(a)?.value ?? 0)) best.set(a, { value, rule, other: b });
  }
  const out: Record<string, string> = {};
  model.problem.people.forEach((p, i) => {
    if (at[i]! < 0) return;
    const tie = best.get(i);
    out[p.id] = tie ? `${label(state, tie.rule)}: ${model.problem.people[tie.other]!.id}` : "has room";
  });
  return out;
}

export function whyUnseated(state: State, i: number): string {
  const { model } = state;
  const tables = Array.from({ length: model.t }, (_, j) => j);
  if (tables.every((j) => state.members[j]!.length >= model.seats[j]!)) return "no table has a free seat";
  if (tables.every((j) => !model.allowed[i * model.t + j])) return "the seat rules allow them no table";
  return "every table with room would break a hard rule";
}
