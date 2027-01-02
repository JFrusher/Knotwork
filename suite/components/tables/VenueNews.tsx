"use client";

import { useVenuePage } from "@/components/venues/useVenuePage";
import { Button } from "@/components/ui/controls";
import type { TableSetup } from "@/lib/model/types";
import type { VenueSetup } from "@/lib/venues/page";

/**
 * For a setup taken from a venue: says when the venue has since changed theirs.
 * Their copy only changes when they ask for it.
 */
export function VenueNews({ from, onTake, onKeep, onForget }: { from: NonNullable<TableSetup["from"]>; onTake: (now: VenueSetup) => void; onKeep: (now: VenueSetup) => void; onForget: () => void }) {
  const { page, problem } = useVenuePage(from.token);
  // A page taken down stays gone, so there has to be a way to stop being told.
  if (problem) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate">
        <p>
          Could not check {from.venue} for changes to this setup. {problem}
        </p>
        <Button onClick={onForget}>Stop checking</Button>
      </div>
    );
  }
  // One the venue has removed or renamed is nothing new to take.
  const now = page?.setups?.find((setup) => setup.name === from.name);
  if (!now || JSON.stringify(now) === from.taken) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border border-gold bg-gold/10 p-3 text-sm text-charcoal">
      <p className="min-w-48 flex-1">{from.venue} has changed this setup since you took it. Using theirs replaces your changes to it.</p>
      <Button tone="primary" onClick={() => onTake(now)}>
        Use their new one
      </Button>
      <Button onClick={() => onKeep(now)}>Keep mine</Button>
    </div>
  );
}
