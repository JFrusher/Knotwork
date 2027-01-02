"use client";

import { WholeTable } from "@/components/tables/TableDrawing";
import { inCentimetres } from "@/components/tables/venueSheet";
import type { CallSheet } from "@/lib/suppliers/callSheet";
import { BROUGHT_BY } from "@/lib/tables/sheet";

/** How the couple's tables are laid, on a supplier's sheet: each way drawn, its tables and what it takes. */
export function SheetSetups({ setups }: { setups: NonNullable<CallSheet["setups"]> }) {
  return (
    <section aria-labelledby="setups" className="mb-6">
      <h2 id="setups" className="text-lg text-charcoal">
        Table setups
      </h2>
      <ul className="space-y-6">
        {setups.map(({ setup, tables, on, needs }) => (
          <li key={setup.id}>
            <h3 className="text-charcoal">{setup.name}</h3>
            <p className="text-sm text-slate">{tables.join(", ")}</p>
            <div className="mx-auto h-64 w-full max-w-64">
              <WholeTable table={inCentimetres(on, on.pixelsPerUnit)} setup={setup} />
            </div>
            <ul className="divide-y divide-charcoal/10">
              {needs.map((need) => (
                <li key={`${need.name} ${need.brings}`} className="flex justify-between gap-4 py-2">
                  <span className="text-charcoal">
                    {need.name} <span className="text-sm text-slate">· {BROUGHT_BY[need.brings]}</span>
                  </span>
                  <span className="text-charcoal tabular-nums">{need.total}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
