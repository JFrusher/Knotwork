"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GuestRoom } from "@/components/share/GuestRoom";
import { countPartner } from "@/lib/partners/count";
import { MAKE_VENUE_PAGE, TABLE_KIND_NAMES } from "@/lib/venues/page";
import { drawLayout, useVenuePage } from "./useVenuePage";
import { VenueSetups } from "./VenueSetups";

/** The page a venue's link opens: what tables it has, and the layouts it suggests. */
/** "+44 (0)1234 …" dials without the bracketed nought; words and spaces are not dialled. */
const dialable = (phone: string) => (phone.startsWith("+") ? phone.replace("(0)", "") : phone).replace(/[^\d+]/g, "");

export function VenueView({ token }: { token: string }) {
  const { page, problem } = useVenuePage(token);
  const [shown, setShown] = useState(0);
  const open = page !== null;
  useEffect(() => {
    if (open) countPartner(`/api/venues/${token}`, false);
  }, [open, token]);

  if (!page) {
    return (
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        {problem ? <h1 className="mb-3 text-2xl">Not this link</h1> : null}
        <p className="text-slate">{problem ?? "Opening…"}</p>
      </main>
    );
  }

  const layout = page.layouts[shown];
  const drawn = layout ? drawLayout(layout.room) : null;

  return (
    <main className="guest mx-auto max-w-xl px-4 py-12 sm:py-16">
      <header className="mb-8">
        <h1 className="font-display text-3xl text-charcoal sm:text-4xl">{page.name}</h1>
        {page.maxGuests ? <p className="mt-1 text-slate">Seats up to {page.maxGuests} guests.</p> : null}
        {page.email || page.phone ? (
          <p className="mt-1 flex flex-wrap justify-center gap-x-4 text-charcoal">
            {page.email ? (
              <a className="underline" href={`mailto:${page.email}`}>
                {page.email}
              </a>
            ) : null}
            {page.phone ? (
              <a className="underline" href={`tel:${dialable(page.phone)}`}>
                {page.phone}
              </a>
            ) : null}
          </p>
        ) : null}
        <p className="mt-4">
          <Link href={`/venue/${token}/connect`} className="inline-flex min-h-11 items-center rounded border border-charcoal bg-charcoal px-4 text-parchment">
            Connect with {page.name}
          </Link>
        </p>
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

      {/* First: checking changes nothing of the couple's, and taking a layout does. */}
      {page.stock.length > 0 || page.maxGuests ? (
        <p className="mb-6">
          <Link href={`/venue/${token}/use`} className="underline">
            {page.stock.length > 0 ? "Check my plan against these tables" : "Check my plan against this limit"}
          </Link>
        </p>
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
              <p className="mt-4">
                <Link href={`/venue/${token}/use?layout=${shown}&name=${encodeURIComponent(layout!.name)}`} className="underline">
                  Use this layout in my wedding
                </Link>
              </p>
            </>
          ) : null}
        </section>
      ) : null}

      {page.setups?.length ? <VenueSetups token={token} setups={page.setups} /> : null}

      <aside className="mt-12 border-t border-charcoal/10 pt-4">
        <h2 className="text-lg text-charcoal">Do you run a venue?</h2>
        <p className="mb-3 text-sm text-slate">Make a page like this one for your own tables and layouts. Free.</p>
        <Link href={MAKE_VENUE_PAGE} className="inline-flex min-h-11 items-center rounded border border-charcoal/30 bg-parchment px-4 text-charcoal">
          Make your venue page
        </Link>
      </aside>
    </main>
  );
}
