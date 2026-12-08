import type { BudgetLine } from "@/lib/model/types";
import { newId } from "@/lib/model/ids";

/**
 * The usual split of a wedding budget, as shares of 100: a starting plan for
 * Money, edited line by line once it is there.
 */
export const SHARES: ReadonlyArray<readonly [what: string, percent: number]> = [
  ["Venue and catering", 45],
  ["Photography and video", 12],
  ["Flowers and decor", 8],
  ["Music and entertainment", 8],
  ["Outfits, hair and makeup", 8],
  ["Rings", 3],
  ["Stationery", 2],
  ["Cake", 2],
  ["Transport", 2],
  ["Favors and gifts", 2],
  ["Set aside for surprises", 8],
];

export function usualPlan(total: number): BudgetLine[] {
  return SHARES.map(([what, percent]) => ({ id: newId("line"), what, amount: Math.round((total * percent) / 100) }));
}

export const planned = (plan: readonly BudgetLine[]): number => plan.reduce((sum, line) => sum + line.amount, 0);
