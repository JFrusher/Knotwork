"use client";

import type { Knotwork } from "@jfrusher/knotwork";
import { needs } from "@/lib/tables/needs";
import { placesAt, type VenueTable } from "@/lib/tables/sheet";
import type { TableSetup } from "@/lib/model/types";
import { inCentimetres, venueSheet } from "./venueSheet";
import { WholeTable } from "./TableDrawing";

/** The tables laid one way, as the venue is sent them. */
export const tablesLaid = (doc: Knotwork, setupId: string): VenueTable[] => venueSheet(doc).tables.filter((table) => table.setupId === setupId);

/** One way of laying a table, drawn on the first table laid so, with how many of each thing its tables need. */
export function SetupPicture({ setup, tables }: { setup: TableSetup; tables: VenueTable[] }) {
  const rows = needs(setup, tables.map(placesAt));
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <div className="h-52 shrink-0 rounded-lg bg-parchment sm:w-52">
        <WholeTable table={tables[0]?.shape ?? inCentimetres({ type: "round", capacity: 8 }, 1)} setup={setup} />
      </div>
      <ul className="grid min-w-0 flex-1 grid-cols-2 content-start gap-x-4 gap-y-0.5 text-sm text-charcoal">
        {rows.map((row) => (
          <li key={`${row.name}-${row.brings}`} className="flex justify-between gap-2">
            <span className="truncate">{row.name}</span>
            {/* Laid on no table yet, there is nothing to count. */}
            {tables.length > 0 ? <span className="text-slate tabular-nums">{row.total}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
