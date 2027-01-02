/** Giving two people chairs side by side, by where the chairs are, so any shape of table will do. */
export interface Chair {
  x: number;
  y: number;
  /** On a long side of a straight table: which of the two. Facing across is not next to. */
  side?: number;
}

/** Whether two chairs are next to each other: no further apart than a chair's nearest neighbour, with a little give. */
export function adjacent(chairs: readonly Chair[], i: number, j: number): boolean {
  // shortcut: an oval still counts facing chairs as next to when they are near; give it sides if anyone minds.
  const across = (a: number, b: number) => (chairs[a]!.side ?? 0) * (chairs[b]!.side ?? 0) < 0;
  const gap = (a: number, b: number) => (across(a, b) ? Infinity : Math.hypot(chairs[a]!.x - chairs[b]!.x, chairs[a]!.y - chairs[b]!.y));
  const nearest = (a: number) => Math.min(...chairs.flatMap((_, b) => (b === a ? [] : [gap(a, b)])));
  return i !== j && !across(i, j) && gap(i, j) <= 1.25 * Math.min(nearest(i), nearest(j));
}

/**
 * Who sits on which chair of one table. `present` are the guests at it,
 * `current` their chairs if it already has numbered ones, which are kept where
 * no pair needs them. A pair that cannot be given neighbouring chairs (one of
 * them is already between two others) is left out of `kept`.
 */
export function sideBySide(
  chairs: readonly Chair[],
  present: readonly string[],
  current: ReadonlyArray<string | null>,
  pairs: ReadonlyArray<readonly [string, string]>,
): { seats: Array<string | null>; kept: Array<readonly [string, string]> } {
  const seats: Array<string | null> = chairs.map((_, i) => (current[i] && present.includes(current[i]!) ? current[i]! : null));
  const waiting = present.filter((id) => !seats.includes(id));
  for (let i = 0; i < seats.length; i++) if (seats[i] === null) seats[i] = waiting.shift() ?? null;

  const taken = new Set<number>();
  const kept: Array<readonly [string, string]> = [];
  /** Swaps so that `id` is on chair `to`. */
  const move = (id: string, to: number) => {
    const from = seats.indexOf(id);
    [seats[from], seats[to]] = [seats[to]!, seats[from]!];
  };
  const free = (i: number) => !taken.has(i);
  for (const pair of pairs) {
    const [a, b] = pair;
    const [at, bt] = [seats.indexOf(a), seats.indexOf(b)];
    if (at < 0 || bt < 0) continue;
    if (!adjacent(chairs, at, bt)) {
      // Whoever an earlier pair has seated stays put, and the other comes to them.
      const firsts = taken.has(at) ? [at] : taken.has(bt) ? [bt] : [at, bt, ...chairs.keys()];
      const moving = taken.has(bt) && !taken.has(at) ? a : b;
      const staying = moving === a ? b : a;
      if (!free(seats.indexOf(moving))) continue;
      const place = firsts
        .flatMap((i) => [...chairs.keys()].filter((j) => free(j) && adjacent(chairs, i, j)).map((j) => [i, j] as const))
        .find(([i]) => free(i) || seats[i] === staying);
      if (!place) continue;
      move(staying, place[0]);
      move(moving, place[1]);
    }
    taken.add(seats.indexOf(a)).add(seats.indexOf(b));
    kept.push(pair);
  }
  return { seats, kept };
}
