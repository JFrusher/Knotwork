import { rng } from "./rng.js";
import type { State } from "./state.js";

/** Whether two people sit side by side at a round table. */
export function neighbours(table: number[], i: number, j: number): boolean {
  const gap = Math.abs(table.indexOf(i) - table.indexOf(j));
  return gap === 1 || gap === table.length - 1;
}

/**
 * The order round each table: start in id order, then swap two seats while that
 * pleases the next-to rules more. Each table is small, so this is quick.
 */
export function seatOrder(state: State): number[][] {
  const { model } = state;
  const value = new Map<string, number>();
  for (const { i, j, value: v } of model.next) {
    const key = i < j ? `${i}|${j}` : `${j}|${i}`;
    value.set(key, (value.get(key) ?? 0) + v);
  }
  return state.members.map((members) => {
    const seats = [...members].sort((a, b) => a - b);
    if (value.size === 0) return seats;
    const pair = (a: number, b: number) => value.get(a < b ? `${a}|${b}` : `${b}|${a}`) ?? 0;
    const total = () => seats.reduce((s, a, k) => s + (seats.length > 2 || k === 0 ? pair(a, seats[(k + 1) % seats.length]!) : 0), 0);
    if (!seats.some((a) => seats.some((b) => pair(a, b) !== 0))) return seats;
    // Swapping gets stuck, so it is tried again from shuffled orders and the best kept.
    const random = rng(1);
    let order = [...seats];
    let top = total();
    for (let start = 0; start < 30; start++) {
      for (let x = seats.length - 1; start > 0 && x > 0; x--) {
        const y = Math.floor(random() * (x + 1));
        [seats[x], seats[y]] = [seats[y]!, seats[x]!];
      }
      let best = total();
      for (let improved = true; improved; ) {
        improved = false;
        for (let x = 0; x < seats.length; x++) {
          for (let y = x + 1; y < seats.length; y++) {
            [seats[x], seats[y]] = [seats[y]!, seats[x]!];
            const now = total();
            if (now > best) [best, improved] = [now, true];
            else [seats[x], seats[y]] = [seats[y]!, seats[x]!];
          }
        }
      }
      if (best > top) [top, order] = [best, [...seats]];
    }
    return order;
  });
}
