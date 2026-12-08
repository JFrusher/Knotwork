import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Free wedding calculators",
  description: "Free wedding planning calculators: budget, drinks, tables, a day timeline and a family photo list. No sign-up.",
  alternates: { canonical: "/calculators" },
};

const CALCULATORS = [
  ["/calculators/budget", "Budget calculator", "Split your total across venue, photos, flowers and the rest."],
  ["/calculators/drinks", "Drinks calculator", "Bottles, cases and ice for the number coming."],
  ["/calculators/tables", "Table calculator", "How many tables your guest count needs."],
  ["/calculators/timeline", "Day timeline template", "A whole day, timed from your ceremony."],
  ["/calculators/family-photos", "Family photo list", "The group shots, in an order that lets relatives leave."],
] as const;

export default function CalculatorsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl">Free wedding calculators</h1>
      <p className="mt-4 max-w-2xl text-slate">No sign-up. Each one is a real part of Knotwork, so what you work out is saved as the start of your wedding, in this browser.</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {CALCULATORS.map(([href, name, what]) => (
          <li key={href} className="rounded-lg border border-stone p-4">
            <Link href={href} className="text-lg underline underline-offset-2 hover:text-charcoal">
              {name}
            </Link>
            <p className="mt-1 text-slate">{what}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
