/**
 * `solve`, found by the annealing search in `./engine`: the same input, result,
 * weights and reasons. Slower (a second or a few), so run it off the page.
 */
import { solve as search } from "./engine/solve.js";
import { fromWedding } from "./engine/wedding.js";
import { score, type Plan } from "./score.js";
import type { SolveInput, SolveResult } from "./solve.js";
import { whyAt } from "./why.js";

/** The wedding as the engine reads it. */
export function asProblem(input: SolveInput) {
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  // Id order, so the order guests and tables arrive in does not change the plan.
  const plan: Plan = { ...input, guests: new Map([...input.guests].sort(([a], [b]) => (a < b ? -1 : 1))), tables: [...input.tables].sort(byId) };
  return { plan, problem: fromWedding({ ...plan, frozen: input.frozen }) };
}

export function solveAnnealed(input: SolveInput): SolveResult {
  const { plan, problem } = asProblem(input);
  const result = search(problem, { seed: input.seed, ...(input.from ? { from: input.from } : {}) });
  const at = new Map<string, string[]>(plan.tables.map((t) => [t.id, []]));
  for (const id of plan.guests.keys()) {
    const table = result.assignment[id];
    if (table !== undefined) at.get(table)!.push(id);
  }
  const final = score(plan, at);
  const why: Record<string, string> = {};
  for (const ids of at.values()) for (const id of ids) why[id] = whyAt(plan, id, ids.filter((o) => o !== id), input.groupNames ?? {});
  const open = plan.tables.some((t) => at.get(t.id)!.length < t.capacity);
  const unplaced = [...plan.guests.keys()]
    .filter((id) => !(id in result.assignment))
    .map((guestId) => ({ guestId, reason: open ? "every table with room has someone they must be kept apart from" : "no table has a free seat" }));
  return { assignment: result.assignment, unplaced, score: final.total, byTable: final.byTable, why };
}
