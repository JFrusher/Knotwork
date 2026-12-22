import type { Knotwork } from "@jfrusher/knotwork";

/**
 * What the couple's own use adds up to, kept in the wedding file for their
 * Wrapped. Counts only: guests are keyed by id and never named.
 */
export interface Tally {
  /** Active minutes per place: a tool's route ("seating") or "overview". */
  minutes: Record<string, number>;
  /** Edits per slice ("seating", "guests"). */
  edits: Record<string, number>;
  undos: number;
  /** Times each guest was moved from one table to another. */
  moves: Record<string, number>;
  /** Seating versions saved. */
  plans: number;
  /** Active minutes in each hour of the day, 0 to 23. */
  byHour: number[];
  /** Days (YYYY-MM-DD) the wedding was worked on, oldest first. */
  days: string[];
}

export const emptyTally = (): Tally => ({ minutes: {}, edits: {}, undos: 0, moves: {}, plans: 0, byHour: Array(24).fill(0), days: [] });

const record = (v: unknown): Record<string, number> =>
  typeof v === "object" && v !== null && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === "number"))
    : {};
const num = (v: unknown) => (typeof v === "number" ? v : 0);

/** The wedding's tally, with anything missing or malformed read as nothing. */
export function readTally(doc: Pick<Knotwork, "tally">): Tally {
  const t: Record<string, unknown> = doc.tally;
  const byHour = Array.isArray(t["byHour"]) ? t["byHour"] : [];
  return {
    minutes: record(t["minutes"]),
    edits: record(t["edits"]),
    undos: num(t["undos"]),
    moves: record(t["moves"]),
    plans: num(t["plans"]),
    byHour: Array.from({ length: 24 }, (_, h) => num(byHour[h])),
    days: Array.isArray(t["days"]) ? t["days"].filter((d): d is string => typeof d === "string") : [],
  };
}

/** Counted since the last write to the file. Kept in memory, so a tab closed first loses at most a few minutes. */
export type Pending = Tally;

const add = (into: Record<string, number>, from: Record<string, number>) => {
  for (const [k, v] of Object.entries(from)) into[k] = (into[k] ?? 0) + v;
};

/** The tally with `pending` added. */
export function withPending(tally: Tally, pending: Pending): Tally {
  const next: Tally = {
    minutes: { ...tally.minutes },
    edits: { ...tally.edits },
    undos: tally.undos + pending.undos,
    moves: { ...tally.moves },
    plans: tally.plans + pending.plans,
    byHour: tally.byHour.map((m, h) => m + pending.byHour[h]!),
    days: [...new Set([...tally.days, ...pending.days])].sort(),
  };
  add(next.minutes, pending.minutes);
  add(next.edits, pending.edits);
  add(next.moves, pending.moves);
  return next;
}

/**
 * Two people's copies of one tally, each added to since they last matched, as one.
 * shortcut: of two additions to one count the smaller is lost; count per person if Wrapped must be exact.
 */
export function larger(a: Tally, b: Tally): Tally {
  const most = (x: Record<string, number>, y: Record<string, number>) => {
    const out = { ...x };
    for (const [k, v] of Object.entries(y)) out[k] = Math.max(out[k] ?? 0, v);
    return out;
  };
  return {
    minutes: most(a.minutes, b.minutes),
    edits: most(a.edits, b.edits),
    undos: Math.max(a.undos, b.undos),
    moves: most(a.moves, b.moves),
    plans: Math.max(a.plans, b.plans),
    byHour: a.byHour.map((m, h) => Math.max(m, b.byHour[h]!)),
    days: [...new Set([...a.days, ...b.days])].sort(),
  };
}

/** Guests who had a table and now have another one (not none), from two raw `guests` slices. */
export function moved(before: unknown, after: unknown): string[] {
  if (typeof before !== "object" || before === null || typeof after !== "object" || after === null) return [];
  const table = (g: unknown) => (typeof g === "object" && g !== null ? (g as { assignedTableId?: unknown }).assignedTableId : undefined);
  return Object.entries(after).filter(([id, g]) => {
    const was = table((before as Record<string, unknown>)[id]);
    const now = table(g);
    return typeof was === "string" && typeof now === "string" && now !== was;
  }).map(([id]) => id);
}

/** Where a path is worked on: its first part, or "overview" for the front page. */
export const placeOf = (pathname: string): string => pathname.split("/")[1] || "overview";
