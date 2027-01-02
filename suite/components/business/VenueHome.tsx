"use client";

import Link from "next/link";
import { useOwnVenuePage } from "@/components/business/useOwnVenuePage";
import { Booked } from "@/components/suppliers/Booked";
import type { Booking } from "@/lib/suppliers/kept";
import { stockWarnings, tablesLaid } from "@/lib/venues/bookings";
import type { VenuePage } from "@/lib/venues/page";
import type { CallSheet } from "@/lib/suppliers/callSheet";

/** What is wrong with each booking, above the list of them. */
function Needs({ bookings, page }: { bookings: Booking[]; page: VenuePage }) {
  const needs = bookings.flatMap(({ token, sheet }) =>
    sheet ? stockWarnings(sheet, page).map((warning) => ({ token, names: sheet.wedding.names || "The wedding", warning })) : [],
  );
  if (needs.length === 0) return null;
  return (
    <section aria-labelledby="needs" className="mt-6 rounded-lg border border-gold bg-gold/10 p-4">
      <h2 id="needs" className="text-lg text-charcoal">
        Needs you now
      </h2>
      <ul className="divide-y divide-charcoal/10">
        {needs.map(({ token, names, warning }) => (
          <li key={`${token}-${warning}`} className="py-2 text-sm text-charcoal">
            <Link href={`/business/venue/weddings/${token}`} className="underline">
              {names}
            </Link>
            : {warning}
          </li>
        ))}
      </ul>
    </section>
  );
}

function numbers(sheet: CallSheet): string {
  const coming = sheet.numbers?.coming;
  const laid = tablesLaid(sheet)[0]?.summary;
  return [typeof coming === "number" ? `${coming} coming` : "Numbers not shared", laid ? `Tables: ${laid}` : "Room not shared"].join(" · ");
}

/** A venue's bookings, and what in them needs it. */
export function VenueHome() {
  const { page, problem } = useOwnVenuePage();
  return (
    <>
      <Booked
        at="/business/venue/weddings"
        empty="Nothing yet. A couple who connects from your venue page appears here."
        above={(bookings) => (
          <>
            {problem ? (
              <p role="alert" className="mt-6 text-sm text-danger">
                {problem}
              </p>
            ) : null}
            {page ? <Needs bookings={bookings} page={page} /> : null}
          </>
        )}
        detail={numbers}
      />
      <p className="mx-auto max-w-3xl px-4 pb-8 text-sm">
        <Link href="/business/venue/page" className="underline">
          {page === null ? "Make your venue page" : "Your venue page"}
        </Link>
      </p>
    </>
  );
}
