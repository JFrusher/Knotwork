/**
 * The seating engine: who sits where. `solve` does the seating; the rest is
 * for judging a plan, its own or anyone else's.
 */
export { solve, type SolveInput, type SolveResult } from "./solve.js";
export { solveAnnealed } from "./anneal.js";
export { whyNot, wishesMet, type WhyNot } from "./wishes.js";
export { pairAffinity, score, spread, tableScore, violations, isKid, WEIGHTS, type Plan } from "./score.js";
export { apartMap, packedStart } from "./start.js";
export { whyAt } from "./why.js";
export { rng } from "./rng.js";
export type { SeatingConstraint, SeatingGuest, SeatingPriorities, SeatingRule, SeatingTable, SeatingZone } from "./types.js";
