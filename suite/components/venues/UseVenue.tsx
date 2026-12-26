"use client";

import type { SliceName } from "@jfrusher/knotwork";
import Link from "next/link";
import { useState } from "react";
import { GuestRoom } from "@/components/share/GuestRoom";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { Button } from "@/components/ui/controls";
import { changesFor } from "@/lib/library/items";
import { isComing, readGuests } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { drawLayout, useVenuePage } from "./useVenuePage";

const record = (value: unknown) => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});

/** A couple taking a venue's layout, or only its table numbers, into their wedding. */
export function UseVenue({ token, index }: { token: string; index: number | null }) {
  const { page, problem } = useVenuePage(token);
  const status = useKnotworkStore((state) => state.status);
  const doc = useKnotworkStore((state) => state.doc);
  const [done, setDone] = useState(false);

  if (!page) return <p className="mx-auto max-w-md px-4 py-24 text-center text-slate">{problem ?? "Opening…"}</p>;

  // No index: only checking their plan against the tables, which replaces nothing.
  const layout = index === null ? undefined : page.layouts[index];
  // An old address: the layout has gone, and what is left must not be taken in its place.
  if (!layout && (index !== null || page.stock.length === 0)) {
    return (
      <p className="mx-auto max-w-md px-4 py-24 text-center text-slate">
        {index === null ? "The venue has no table numbers to check against." : "That layout is no longer there."}{" "}
        <Link href={`/venue/${token}`} className="underline">
          See what {page.name} has now
        </Link>
      </p>
    );
  }
  const drawn = layout ? drawLayout(layout.room) : null;
  const guests = Object.values(readGuests(doc));
  const coming = guests.filter(isComing).length;
  const seated = guests.filter((guest) => guest.assignedTableId).length;

  const apply = () => {
    const state = useKnotworkStore.getState();
    const seating = record(state.raw["seating"]);
    const venueStock =
      page.stock.length > 0 || page.maxGuests ? { venue: page.name, stock: page.stock, ...(page.maxGuests ? { maxGuests: page.maxGuests } : {}) } : undefined;
    const changes: Array<[SliceName, unknown]> = layout
      ? // Their own settings stay: a page says only what a centimetre is on its floor.
        changesFor(
          "room",
          { zones: {}, wallElements: {}, pillars: {}, ...layout.room, settings: { ...record(seating["settings"]), ...layout.room.settings }, venueStock },
          state.raw,
        )
      : [["seating", { ...seating, venueStock }]];
    state.setSlices(changes, { label: `using ${page.name}’s ${layout ? "layout" : "tables"}` });
    setDone(true);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <ToolUndo />
      <h1 className="font-display text-3xl text-charcoal">{layout ? `“${layout.name}” from ${page.name}` : `${page.name}’s tables`}</h1>
      {page.maxGuests ? (
        <p className="mt-2 text-charcoal">
          You have {coming} coming. {page.name} seats {page.maxGuests}.
        </p>
      ) : null}
      {drawn ? <GuestRoom snapshot={drawn} highlight={null} label={`The layout “${layout!.name}”`} zoomLabel="Zoom in" /> : null}
      <p className="mb-4 mt-2 text-sm text-slate">
        {layout
          ? `This replaces your current tables${seated > 0 ? `, and ${seated} seated ${seated === 1 ? "guest becomes" : "guests become"} unseated` : ""}.`
          : "Seating will warn you if your plan needs more tables than they have."}
      </p>
      {done ? (
        <p role="status" className="text-charcoal">
          Done.{" "}
          <Link href="/seating" className="underline">
            Open Seating
          </Link>
        </p>
      ) : (
        <Button tone="primary" disabled={status !== "ready"} onClick={apply}>
          {layout ? "Use this layout" : "Check my plan against these tables"}
        </Button>
      )}
    </div>
  );
}
