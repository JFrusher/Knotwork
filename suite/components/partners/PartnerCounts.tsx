import type { Counts } from "@/lib/partners/counts";

const times = (n: number) => `${n} ${n === 1 ? "time" : "times"}`;

/** What a venue or supplier sees about their own link. `use` says what using it is. */
export function PartnerCounts({ counts, use }: { counts: Counts; use: string }) {
  return (
    <p className="text-slate">
      In the last 30 days: opened {times(counts.opened)}, {use} {times(counts.used)}. We do not record who.
    </p>
  );
}
