"use client";

import { SupplierDay } from "@/components/business/SupplierDay";
import { useOwnVenuePage } from "@/components/business/useOwnVenuePage";
import type { CallSheet } from "@/lib/suppliers/callSheet";
import { stockWarnings, tablesLaid } from "@/lib/venues/bookings";

/** One booked wedding as its venue reads it: what is wrong and what is laid, above the sheet they were sent. */
export function VenueRoom({ token, charis }: { token: string; charis: boolean }) {
  const { page, problem } = useOwnVenuePage();
  const about = (sheet: CallSheet) => {
    const warnings = page ? stockWarnings(sheet, page) : [];
    const laid = tablesLaid(sheet);
    return (
      <>
        {problem ? (
          <p role="alert" className="mb-6 text-sm text-danger">
            {problem}
          </p>
        ) : null}
        {warnings.length > 0 ? (
          <ul aria-label="Warnings" className="mb-6 rounded-lg border border-gold bg-gold/10 p-4 text-sm text-charcoal">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}
        {laid.length > 0 ? (
          <section aria-labelledby="laid" className="mb-6">
            <h2 id="laid" className="text-lg text-charcoal">
              Tables
            </h2>
            <ul className="divide-y divide-charcoal/10">
              {laid.map(({ name, summary }, index) => (
                <li key={index} className="py-2 text-charcoal">
                  {name ? `${name}: ` : ""}
                  {summary}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </>
    );
  };
  return <SupplierDay token={token} charis={charis} home="/business/venue" above={about} />;
}
