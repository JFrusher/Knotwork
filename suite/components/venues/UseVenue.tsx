"use client";

import type { SliceName } from "@jfrusher/knotwork";
import Link from "next/link";
import { useState } from "react";
import { GuestRoom } from "@/components/share/GuestRoom";
import { ToolUndo } from "@/components/shell/ToolUndo";
import { Button, Check } from "@/components/ui/controls";
import { changesFor } from "@/lib/library/items";
import { hasContent, summarise } from "@/lib/model/content";
import { readGuests } from "@/lib/model/slices";
import { eventChange } from "@/lib/model/useSuite";
import { countPartner } from "@/lib/partners/count";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { drawLayout, useVenuePage } from "./useVenuePage";
import { dining } from "@/lib/rsvp/dining";

const record = (value: unknown) => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});

/** Whether the wedding this page would change is here yet. */
export function useMyWedding() {
  // Until this device has the account's wedding, "nobody is seated" may only mean "not here yet".
  const waiting = useKnotworkStore((state) => state.status !== "ready" || (state.weddingId === null && (state.cloudStatus === "syncing" || state.cloudStatus === "choosing")));
  // The account did not answer, and nothing is here: there may be a wedding this page cannot see.
  const unreachable = useKnotworkStore((state) => state.weddingId === null && state.cloudUnstarted && !hasContent(summarise(state.raw)));
  return { waiting, unreachable };
}

/** A couple taking a venue's layout, or only its table numbers, into their wedding. */
export function UseVenue({ token, index, name }: { token: string; index: number | null; name?: string }) {
  const { page, problem } = useVenuePage(token);
  const { waiting, unreachable } = useMyWedding();
  const doc = useKnotworkStore((state) => state.doc);
  const [done, setDone] = useState(false);
  // Null until they choose: ticked for them only where it would replace nothing.
  const [useName, setUseName] = useState<boolean | null>(null);

  if (!page) return <p className="mx-auto max-w-md px-4 py-24 text-center text-slate">{problem ?? "Opening…"}</p>;

  // No index: only checking their plan against the tables, which replaces nothing.
  // The name too: a venue that removes a layout moves the ones after it up a place.
  const at = index === null ? undefined : page.layouts[index];
  const layout = name === undefined || at?.name === name ? at : undefined;
  // An old address: the layout has gone, and what is left must not be taken in its place.
  if (!layout && (index !== null || page.stock.length === 0 && !page.maxGuests)) {
    return (
      <p className="mx-auto max-w-md px-4 py-24 text-center text-slate">
        {index === null ? "The venue has no numbers to check against." : "That layout is no longer there."}{" "}
        <Link href={`/venue/${token}`} className="underline">
          See what {page.name} has now
        </Link>
      </p>
    );
  }
  const drawn = layout ? drawLayout(layout.room) : null;
  const guests = Object.values(readGuests(doc));
  const coming = dining(doc).length;
  const seated = guests.filter((guest) => guest.assignedTableId).length;

  const venueName = useName ?? !doc.event.venueName;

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
    if (layout && venueName) changes.push(...eventChange(state.doc, { venueName: page.name }));
    state.setSlices(changes, { label: `using ${page.name}’s ${layout ? "layout" : "tables"}` });
    if (layout) countPartner(`/api/venues/${token}`, true);
    setDone(true);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <ToolUndo />
      <h1 className="font-display text-3xl text-charcoal">{layout ? `“${layout.name}” from ${page.name}` : page.stock.length > 0 ? `${page.name}’s tables` : `Seats at ${page.name}`}</h1>
      {page.maxGuests && !waiting && !unreachable ? (
        <p className="mt-2 text-charcoal">
          {guests.length === 0 ? "You have no guests on your list yet." : `You have ${coming} coming.`} {page.name} seats {page.maxGuests}.
        </p>
      ) : null}
      {/* A planner has several, and this changes the one open now. */}
      {!waiting && !unreachable ? <p className="mt-2 text-sm text-charcoal">{doc.event.coupleNames ? `For the wedding of ${doc.event.coupleNames}.` : "For a wedding with no names yet."}</p> : null}
      {drawn ? <GuestRoom snapshot={drawn} highlight={null} label={`The layout “${layout!.name}”`} zoomLabel="Zoom in" /> : null}
      <p className="mb-4 mt-2 text-sm text-slate">
        {waiting
          ? "Opening your wedding…"
          : unreachable
          ? "Your wedding could not be opened just now. Check your connection, then reload this page."
          : layout
          ? `This replaces your current tables${seated > 0 ? `, and ${seated} seated ${seated === 1 ? "guest becomes" : "guests become"} unseated` : ""}.`
          : page.stock.length > 0
            ? "Seating will warn you if your plan needs more tables than they have."
            : "Seating will warn you if you have more guests coming than they seat."}
      </p>
      {done ? (
        <p role="status" className="text-charcoal">
          Done.{" "}
          <Link href="/seating" className="underline">
            Open Seating
          </Link>
        </p>
      ) : (
        <div className="space-y-4">
          {layout && !waiting && !unreachable && doc.event.venueName !== page.name ? (
            <Check
              label={doc.event.venueName ? `Change your venue from “${doc.event.venueName}” to “${page.name}”` : `Use “${page.name}” as your venue name`}
              checked={venueName}
              onChange={setUseName}
            />
          ) : null}
          <Button tone="primary" disabled={waiting || unreachable} onClick={apply}>
            {layout ? "Use this layout" : page.stock.length > 0 ? "Check my plan against these tables" : "Check my plan against this limit"}
          </Button>
        </div>
      )}
    </div>
  );
}
