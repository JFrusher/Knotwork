import type { Bucket } from "./stats";
import { STEPS } from "./steps";

/** One row of `visit_counts`, less its day. */
export interface VisitRow {
  step: string;
  phone: boolean;
  example: boolean;
  count: number;
}

const total = (rows: VisitRow[]) => rows.reduce((sum, r) => sum + r.count, 0);

const byStep = (rows: VisitRow[]): Bucket[] =>
  Object.entries(STEPS)
    .map(([step, label]) => ({ label, value: total(rows.filter((r) => r.step === step)) }))
    .filter((bucket) => bucket.value > 0);

/** Opens of each step, in everyone's visits and in the example's, and the percentage on a phone. */
export function visitBuckets(rows: VisitRow[]): { all: Bucket[]; example: Bucket[]; phone: number } {
  const all = total(rows);
  return {
    all: byStep(rows),
    // Opening it is its own line above, not a page looked at.
    example: byStep(rows.filter((r) => r.example && r.step !== "example-opened")),
    phone: all ? Math.round((total(rows.filter((r) => r.phone)) / all) * 100) : 0,
  };
}
