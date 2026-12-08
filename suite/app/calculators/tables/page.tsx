import type { Metadata } from "next";
import { TableCalculator } from "@/components/calculators/Calculators";

export const metadata: Metadata = {
  title: "Wedding table calculator",
  description: "How many guest tables you need for your wedding, from your guest count, seats per table and top table.",
  alternates: { canonical: "/calculators/tables" },
};

/** Outside the app's route group, like the drinks calculator: no wedding, no account, and a search engine finds a working page. */
export default function TableCalculatorPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl">Wedding table calculator</h1>
      <p className="mt-4 max-w-2xl text-slate">Type how many are coming and how many sit at each table. Nothing you type is kept or sent anywhere.</p>
      <TableCalculator />
    </main>
  );
}
