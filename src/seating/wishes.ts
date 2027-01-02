/**
 * Whether a plan does what the couple asked, wish by wish, and why a wish was
 * missed. A wish is named by its place in `brief.rules`.
 */
import { asProblem } from "./anneal.js";
import { check } from "./engine/check.js";
import type { Rule } from "./engine/problem.js";
import { solve } from "./engine/solve.js";
import { wishRule } from "./engine/wedding.js";
import type { SolveInput } from "./solve.js";

export type WhyNot =
  /** A plan that meets it was found: this one scored higher overall. */
  | { kind: "possible" }
  /** Not even with the other wishes gone. */
  | { kind: "impossible" }
  /** Met once any one of these other wishes is dropped. */
  | { kind: "clashes"; with: number[] }
  /** No single other wish is to blame. */
  | { kind: "crowded" };

const wishesOf = (input: SolveInput) =>
  input.brief.rules.flatMap((wish, index) => {
    const rule = wishRule(asProblem(input).plan, wish);
    return rule ? [{ index, rule }] : [];
  });

/** How the plan does on one wish: null when it asks nothing of anybody here. */
function metBy(input: SolveInput, assignment: Record<string, string>, rule: Rule): boolean | null {
  const { met, total } = check(asProblem(input).problem, { assignment, seats: {} }, rule);
  return total === 0 ? null : met === total;
}

export function wishesMet(input: SolveInput, assignment: Record<string, string>): Array<{ index: number; met: boolean }> {
  return wishesOf(input).flatMap(({ index, rule }) => {
    const met = metBy(input, assignment, rule);
    return met === null ? [] : [{ index, met }];
  });
}

/** Found by solving again rather than guessed. Several searches: run it off the page. */
export function whyNot(input: SolveInput, index: number, iterations = 30_000): WhyNot {
  const wishes = wishesOf(input);
  const mine = wishes.find((w) => w.index === index);
  if (!mine) throw new Error(`rule ${index} is not a wish`);
  const others = wishes.flatMap((w) => (w.index === index ? [] : [w.index]));
  /** Met by a plan made with this wish and only these others. */
  const fits = (keep: number[]) => {
    const dropped = new Set(others.filter((i) => !keep.includes(i)));
    const trial = { ...input, brief: { ...input.brief, rules: input.brief.rules.filter((_, i) => !dropped.has(i)) } };
    return metBy(input, solve(asProblem(trial).problem, { iterations, seed: input.seed }).assignment, mine.rule) === true;
  };
  // The plan on screen weighed it against everything else; this search may meet it.
  if (fits(others)) return { kind: "possible" };
  if (!fits([])) return { kind: "impossible" };
  const clashes = others.filter((other) => fits(others.filter((i) => i !== other)));
  return clashes.length > 0 ? { kind: "clashes", with: clashes } : { kind: "crowded" };
}
