import type { Metadata } from "next";
import { JsonLd, calculator } from "@/components/seo/JsonLd";
import { CalculatorFrame } from "@/components/calculators/CalculatorFrame";
import { MoneyPage } from "@/components/money/MoneyPage";
import { charisAvailable } from "@/lib/env";

export const metadata: Metadata = {
  title: "Wedding budget calculator",
  description: "Split your wedding budget into venue, photos, flowers, outfits and the rest, then change any line. Free, no sign-up.",
  alternates: { canonical: "/calculators/budget" },
};

/** The real tool, with a line for search engines above it: whatever is worked out here is already the start of a wedding. */
export default function BudgetCalculatorPage() {
  return (
    <>
      <JsonLd data={calculator("Wedding budget calculator", "Split your wedding budget into venue, photos, flowers, outfits and the rest, then change any line. Free, no sign-up.", "/calculators/budget")} />
      <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
        <h1 className="text-3xl">Wedding budget calculator</h1>
        <p className="mt-3 max-w-2xl text-slate">
          Type your total and it is split the way weddings usually spend it. Change any line, add your own, and track what your suppliers cost against it.
        </p>
      </div>
      <CalculatorFrame calculator="budget" charis={charisAvailable()}>
        <MoneyPage />
      </CalculatorFrame>
    </>
  );
}
