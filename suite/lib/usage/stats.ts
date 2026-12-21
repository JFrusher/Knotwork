import { funnel, type UsageRow } from "./funnel";

/** A `usage_daily` row, all of it. */
export interface Night extends UsageRow {
  tables: number;
  tools_on: number | null;
  sittings: number;
  feedback: number;
  problems: number;
  days_to_wedding: number | null;
}

export interface Rating {
  topic: string;
  rating: number;
  created_at: string;
  /** The page the box was opened on: only its first path segment is ever shown. */
  page: string;
}

export interface Bucket {
  label: string;
  value: number;
}

const DAY = 86_400_000;

/** Each wedding's newest night. */
export function latest(rows: Night[]): Night[] {
  const byRef = new Map<string, Night>();
  for (const row of [...rows].sort((a, b) => a.day.localeCompare(b.day))) byRef.set(row.ref, row);
  return [...byRef.values()];
}

/** Count values into `[from, to)` buckets, then a last open one. `labels` has one more entry than `edges`. */
export function histogram(values: number[], edges: number[], labels: string[]): Bucket[] {
  const counts = labels.map(() => 0);
  for (const v of values) {
    const i = edges.findIndex((edge) => v < edge);
    counts[i === -1 ? edges.length : i] += 1;
  }
  return labels.map((label, i) => ({ label, value: counts[i] ?? 0 }));
}

/** How many of `timestamps` fall on each of the last `days` UTC days up to `today`, oldest first, zeros included. */
export function perDay(timestamps: string[], days: number, today: Date): Bucket[] {
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const counts = new Map<string, number>();
  for (const t of timestamps) counts.set(t.slice(0, 10), (counts.get(t.slice(0, 10)) ?? 0) + 1);
  return Array.from({ length: days }, (_, i) => {
    const day = new Date(end - (days - 1 - i) * DAY).toISOString().slice(0, 10);
    return { label: day, value: counts.get(day) ?? 0 };
  });
}

export function cumulative(series: Bucket[], before = 0): Bucket[] {
  let total = before;
  return series.map((b) => ({ label: b.label, value: (total += b.value) }));
}

export function average(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function median(values: number[]): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  if (!sorted.length) return null;
  return Number.isInteger(mid) ? ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2 : (sorted[Math.floor(mid)] ?? null);
}

/** Where weddings are in their planning: how long until the day. */
export function planningStage(rows: Night[]): Bucket[] {
  const dated = rows.filter((r) => r.days_to_wedding !== null).map((r) => r.days_to_wedding as number);
  const buckets = histogram(dated, [0, 31, 91, 181, 366], ["Already happened", "Under 30 days", "1 to 3 months", "3 to 6 months", "6 to 12 months", "Over a year"]);
  return [...buckets, { label: "No date set", value: rows.length - dated.length }];
}

/** Whole-number percentage, zero when there is nothing to divide by. */
export const pct = (part: number, whole: number): number => (whole ? Math.round((part / whole) * 100) : 0);

/** The first path segment of a page the feedback box was on: `/seating/anything` is `seating`. Nothing else leaves the server. */
export function area(page: string): string {
  return page.split(/[?#]/)[0]?.split("/").filter(Boolean)[0] ?? "home";
}

export function ratingsByTopic(ratings: Rating[]): { topic: string; count: number; average: number }[] {
  const groups = Map.groupBy(ratings, (r) => r.topic);
  return [...groups]
    .map(([topic, list]) => ({ topic, count: list.length, average: average(list.map((r) => r.rating)) ?? 0 }))
    .sort((a, b) => a.average - b.average);
}

/** Plain sentences about what the numbers say, so the page does not leave the reading to chance. */
export function insights(rows: Night[], ratings: Rating[]): string[] {
  const now = latest(rows);
  const n = now.length;
  if (n === 0) return ["No weddings counted yet. The first nightly snapshot fills this page."];
  const out: string[] = [];
  if (n < 10) out.push(`Small sample: ${n} wedding${n === 1 ? "" : "s"}. One wedding moves a percentage by ${pct(1, n)} points, so read these as stories, not trends.`);

  const stages = funnel(rows).stages;
  let worst: { from: string; to: string; lost: number } | null = null;
  for (let i = 1; i < stages.length; i += 1) {
    const prev = stages[i - 1];
    const next = stages[i];
    if (prev && next && prev.reached - next.reached > (worst?.lost ?? 0)) worst = { from: prev.label, to: next.label, lost: prev.reached - next.reached };
  }
  if (worst) out.push(`Biggest drop in the stage list: ${worst.from} to ${worst.to}, ${worst.lost} fewer wedding${worst.lost === 1 ? "" : "s"}.`);

  const empty = now.filter((r) => r.guests === 0).length;
  if (empty) out.push(`${empty} of ${n} haven't added a guest yet.`);
  const unseated = now.filter((r) => r.guests > 0 && r.seated === 0).length;
  if (unseated) out.push(`${unseated} ${unseated === 1 ? "has" : "have"} guests but nobody seated.`);
  const noPlan = now.filter((r) => r.guests > 0 && r.timeline_blocks === 0).length;
  if (noPlan) out.push(`${noPlan} ${noPlan === 1 ? "has" : "have"} guests but no timeline block.`);
  const stalled = now.filter((r) => r.guests > 0 && r.seated === r.guests && !r.stationery_started).length;
  if (stalled) out.push(`${stalled} fully seated but haven't started cards.`);

  const topics = ratingsByTopic(ratings);
  const low = topics[0];
  if (low) out.push(`Lowest rated area: ${low.topic}, ${low.average.toFixed(1)} stars over ${low.count} rating${low.count === 1 ? "" : "s"}.`);
  const problems = ratings.filter((r) => r.topic === "problem").length;
  if (problems) out.push(`${problems} problem report${problems === 1 ? "" : "s"}, most from ${[...Map.groupBy(ratings.filter((r) => r.topic === "problem"), (r) => area(r.page))].sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? "unknown"}.`);
  return out;
}

