"use client";

import Link from "next/link";
import { inCentimetres } from "@/components/tables/venueSheet";
import { WholeTable } from "@/components/tables/TableDrawing";
import { BRINGS, type Brings, type TableSetup } from "@/lib/model/types";
import { needs } from "@/lib/tables/needs";
import type { VenueSetup } from "@/lib/venues/page";

const WHO: Record<Brings, string> = { venue: "We bring", us: "You bring", supplier: "A supplier brings" };
const EIGHT = { type: "round", capacity: 8 };

/** A setup as the drawing takes it: ids only to tell its things apart on screen. */
const drawable = (setup: VenueSetup): TableSetup => {
  const own = (items: VenueSetup["place"], where: string) => items.map((item, i) => ({ ...item, id: `${where}${i}` }));
  return { ...setup, id: setup.name, place: own(setup.place, "p"), middle: own(setup.middle, "m"), tableIds: [] };
};

/** How a venue lays its tables, drawn on a round table for eight, with who brings what. */
export function VenueSetups({ token, setups }: { token: string; setups: VenueSetup[] }) {
  return (
    <section aria-labelledby="setups" className="mt-8">
      <h2 id="setups" className="mb-2 text-lg text-charcoal">
        Table setups
      </h2>
      <ul className="space-y-6">
        {setups.map((setup, index) => {
          const drawn = drawable(setup);
          const rows = needs(drawn, [EIGHT.capacity]);
          return (
            <li key={index}>
              <h3 className="text-charcoal">{setup.name}</h3>
              <div className="mx-auto h-64 w-full max-w-64">
                <WholeTable table={inCentimetres(EIGHT, 1)} setup={drawn} />
              </div>
              {BRINGS.map((who) => {
                const theirs = rows.filter((row) => row.brings === who).map((row) => row.name);
                return theirs.length > 0 ? (
                  <p key={who} className="text-sm text-slate">
                    {WHO[who]}: {theirs.join(", ")}.
                  </p>
                ) : null;
              })}
              <p className="mt-2">
                <Link href={`/venue/${token}/use?setup=${index}&name=${encodeURIComponent(setup.name)}`} className="underline">
                  Use “{setup.name}” in my wedding
                </Link>
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
