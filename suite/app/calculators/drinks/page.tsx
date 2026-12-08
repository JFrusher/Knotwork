import type { Metadata } from "next";
import { JsonLd, calculator } from "@/components/seo/JsonLd";
import Link from "next/link";
import { CalculatorFrame } from "@/components/calculators/CalculatorFrame";
import { BarClient } from "@/app/(app)/bar/BarClient";
import { charisAvailable } from "@/lib/env";

export const metadata: Metadata = {
  title: "Wedding drinks calculator",
  description: "How much fizz, wine, beer, spirits, soft drinks and ice to buy for your wedding, in bottles and cases, with what it costs.",
  alternates: { canonical: "/calculators/drinks" },
};

/** The real tool, with a line for search engines above it: whatever is worked out here is already the start of a wedding. */
export default function DrinksCalculatorPage() {
  return (
    <>
      <JsonLd data={calculator("Wedding drinks calculator", "How much fizz, wine, beer, spirits, soft drinks and ice to buy for your wedding, in bottles and cases, with what it costs.", "/calculators/drinks")} />
      <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
        <h1 className="text-3xl">Wedding drinks calculator</h1>
        <p className="mt-3 max-w-2xl text-slate">
          Type how many are coming and change any figure: the amounts are worked out in bottles and cases as you go. Add a price to a line to see what it costs.{" "}
          <Link href="/blog/how-much-drink-for-a-uk-wedding" className="underline underline-offset-2 hover:text-charcoal">
            How the numbers are worked out
          </Link>
          .
        </p>
      </div>
      <CalculatorFrame calculator="drinks" charis={charisAvailable()}>
        <BarClient />
      </CalculatorFrame>
    </>
  );
}
