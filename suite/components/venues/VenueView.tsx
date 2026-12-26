"use client";

import { migrate } from "@jfrusher/knotwork";
import { useEffect, useState } from "react";
import { GuestRoom } from "@/components/share/GuestRoom";
import { readSeating } from "@/lib/model/slices";
import { sharedRoom, sharedTables } from "@/lib/share/snapshot";
import { reportError } from "@/lib/sentry/report";
import { TABLE_KIND_NAMES, venuePageSchema, type VenuePage } from "@/lib/venues/page";

/** A layout as drawn. The page's schema has already dropped what a layout is not. */
function plan(room: VenuePage["layouts"][number]["room"]) {
  const seating = readSeating(migrate({ seating: room }));
  const tables = sharedTables(seating);
  return { tables, room: { ...sharedRoom(seating), animate: false, markSeat: false }, seats: tables.reduce((sum, table) => sum + table.capacity, 0) };
}

/** The page a venue's link opens: what tables it has, and the layouts it suggests. */
export function VenueView({ token }: { token: string }) {
  const [page, setPage] = useState<VenuePage | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const response = await fetch(`/api/venues/${token}`);
        if (!response.ok) {
          setProblem(response.status === 404 ? "This link is not live. Ask the venue for a new one." : "This page could not be opened just now. Try again in a moment.");
          return;
        }
        const opened = venuePageSchema.parse(((await response.json()) as { page: unknown }).page);
        if (live) setPage(opened);
      } catch (cause) {
        reportError(cause, "opening a venue page");
        if (live) setProblem("This page could not be opened. Try again in a moment.");
      }
    })();
    return () => {
      live = false;
    };
  }, [token]);

  if (!page) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        {problem ? <h1 className="mb-3 text-2xl">Not this link</h1> : null}
        <p className="text-slate">{problem ?? "Opening…"}</p>
      </main>
    );
  }

  const layout = page.layouts[shown];
  const drawn = layout ? plan(layout.room) : null;

  return (
    <main className="guest mx-auto max-w-xl px-4 py-12 sm:py-16">
      <header className="mb-8">
        <h1 className="font-display text-3xl text-charcoal sm:text-4xl">{page.name}</h1>
        {page.maxGuests ? <p className="mt-1 text-slate">Seats up to {page.maxGuests} guests.</p> : null}
      </header>

      {page.stock.length > 0 ? (
        <section aria-labelledby="tables" className="mb-6">
          <h2 id="tables" className="text-lg text-charcoal">
            Tables
          </h2>
          <ul className="divide-y divide-charcoal/10">
            {page.stock.map((row, index) => (
              <li key={index} className="flex justify-between gap-4 py-2">
                <span className="text-charcoal">{[TABLE_KIND_NAMES[row.type], row.size, `seats ${row.seats}`].filter(Boolean).join(", ")}</span>
                <span className="shrink-0 text-charcoal tabular-nums">{row.quantity} available</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {page.layouts.length > 0 ? (
        <section aria-labelledby="layouts">
          <h2 id="layouts" className="mb-2 text-lg text-charcoal">
            Suggested layouts
          </h2>
          <div className="mb-3 flex flex-wrap gap-2">
            {page.layouts.map((entry, index) => (
              <button
                key={index}
                type="button"
                aria-pressed={shown === index}
                onClick={() => setShown(index)}
                className="min-h-11 rounded border border-charcoal/30 bg-parchment px-3 text-charcoal aria-pressed:bg-charcoal aria-pressed:text-parchment"
              >
                {entry.name}
              </button>
            ))}
          </div>
          {drawn ? (
            <>
              <p className="text-sm text-slate">
                {drawn.tables.length} {drawn.tables.length === 1 ? "table" : "tables"}, {drawn.seats} seats.
              </p>
              <GuestRoom key={shown} snapshot={drawn} highlight={null} heading="h3" label={`The layout “${layout!.name}”`} zoomLabel="Zoom in" />
            </>
          ) : null}
        </section>
      ) : null}
    </main>
  );
}
