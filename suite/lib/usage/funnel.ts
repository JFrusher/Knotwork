/** One night's counts for one wedding: a row of `usage_daily`. */
export interface UsageRow {
  ref: string;
  day: string;
  guests: number;
  seated: number;
  timeline_blocks: number;
  stationery_started: boolean;
  guest_link: boolean;
  helper_links: number;
}

/** The stages a wedding passes through, in order. */
export const STAGES = [
  { key: "guest", label: "First guest", reached: (r) => r.guests > 0 },
  { key: "half", label: "Half seated", reached: (r) => r.guests > 0 && r.seated * 2 >= r.guests },
  { key: "all", label: "Everyone seated", reached: (r) => r.guests > 0 && r.seated === r.guests },
  { key: "timeline", label: "First timeline block", reached: (r) => r.timeline_blocks > 0 },
  { key: "cards", label: "Cards started", reached: (r) => r.stationery_started },
  { key: "guestLink", label: "Guest link published", reached: (r) => r.guest_link },
  { key: "helper", label: "First helper link", reached: (r) => r.helper_links > 0 },
] as const satisfies readonly { key: string; label: string; reached: (r: UsageRow) => boolean }[];

export interface StageResult {
  label: string;
  /** Weddings that have reached it on any night so far. */
  reached: number;
  /** Day each reached it first, oldest first, as the date alone. */
  firstDays: string[];
}

/** How many weddings reached each stage, and when. Stages are independent: a wedding can print cards before seating anyone. */
export function funnel(rows: UsageRow[]): { weddings: number; stages: StageResult[] } {
  const byRef = Map.groupBy(rows, (r) => r.ref);
  const stages = STAGES.map(({ label, reached }) => {
    const firstDays = [...byRef.values()]
      .map((nights) => nights.filter(reached).map((r) => r.day).sort()[0])
      .filter((day): day is string => day !== undefined)
      .sort();
    return { label, reached: firstDays.length, firstDays };
  });
  return { weddings: byRef.size, stages };
}
