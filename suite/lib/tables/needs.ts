import type { Brings, TableSetup } from "@/lib/model/types";
import { KINDS } from "./kinds";

export interface Need {
  name: string;
  brings: Brings;
  total: number;
}

/**
 * What must be on hand to lay the given tables one way: `places` is how many
 * places each of those tables has. Things of one name from one source are one line.
 */
export function needs(setup: TableSetup, places: number[]): Need[] {
  const seats = places.reduce((sum, n) => sum + n, 0);
  const rows = new Map<string, Need>();
  for (const [items, each] of [[setup.place, seats], [setup.middle, places.length]] as const) {
    for (const item of items) {
      // One with its name rubbed out goes by what it is, so a plate and a fork stay two lines.
      const name = item.name.trim() || KINDS[item.kind].name;
      const key = `${name}\u0000${item.brings}`;
      const row = rows.get(key) ?? { name, brings: item.brings, total: 0 };
      rows.set(key, { ...row, total: row.total + each });
    }
  }
  return [...rows.values()];
}
