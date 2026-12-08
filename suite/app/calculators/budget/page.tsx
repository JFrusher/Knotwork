import type { Metadata } from "next";
import { BudgetCalculator } from "@/components/calculators/Calculators";

export const metadata: Metadata = {
  title: "Wedding budget calculator",
  description: "Split your total wedding budget into venue, photos, flowers, outfits and the rest, with a sum per guest.",
  alternates: { canonical: "/calculators/budget" },
};

/** Outside the app's route group, like the drinks calculator: no wedding, no account, and a search engine finds a working page. */
export default function BudgetCalculatorPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl">Wedding budget calculator</h1>
      <p className="mt-4 max-w-2xl text-slate">Type your total and how many are coming: it splits the money the way UK and US weddings usually spend it. Change any line once it is in your wedding. Nothing you type is kept or sent anywhere.</p>
      <BudgetCalculator />
    </main>
  );
}
