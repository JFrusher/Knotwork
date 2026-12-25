import type { Metadata } from "next";
import { JsonLd, calculator } from "@/components/seo/JsonLd";
import Link from "next/link";
import { CalculatorFrame } from "@/components/calculators/CalculatorFrame";
import { SeatingApp } from "@/app/(app)/(tools)/seating/SeatingClient";
import { LandscapeGate } from "@/components/shell/LandscapeGate";
import { charisAvailable } from "@/lib/env";

export const metadata: Metadata = {
  title: "Wedding table calculator",
  description: "How many tables your wedding needs, laid out in a seating plan you can move and fill with guests. Free, no sign-up.",
  alternates: { canonical: "/calculators/tables" },
};

/** The real tool, with a line for search engines above it: whatever is worked out here is already the start of a wedding. */
export default function TablesCalculatorPage() {
  return (
    <>
      <JsonLd data={calculator("Wedding table calculator", "How many tables your wedding needs, laid out in a seating plan you can move and fill with guests. Free, no sign-up.", "/calculators/tables")} />
      <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
        <h1 className="text-3xl">Wedding table calculator</h1>
        <p className="mt-3 max-w-2xl text-slate">
          Type how many are coming and how many sit at each table, and the tables are laid out in a real seating plan. Move them, then seat your guests.{" "}
          <Link href="/blog/how-many-tables-for-a-wedding" className="underline underline-offset-2 hover:text-charcoal">
            Guide: how many tables you need
          </Link>
          .
        </p>
      </div>
      <CalculatorFrame calculator="tables" charis={charisAvailable()}>
        <LandscapeGate tool="/seating">
          <SeatingApp />
        </LandscapeGate>
      </CalculatorFrame>
    </>
  );
}
