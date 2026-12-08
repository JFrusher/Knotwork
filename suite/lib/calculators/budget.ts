/**
 * The public budget calculator: a total split by the shares couples usually
 * spend, rounded to whole units of their own currency.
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

export interface Split {
  lines: Array<{ what: string; percent: number; amount: number }>;
  perGuest: number | null;
}

export function splitBudget(total: number, guests: number): Split {
  const lines = SHARES.map(([what, percent]) => ({ what, percent, amount: Math.round((total * percent) / 100) }));
  return { lines, perGuest: guests > 0 ? Math.round(total / guests) : null };
}
