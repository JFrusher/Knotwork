import type { Metadata } from "next";
import Link from "next/link";
import { CALCULATORS } from "@/lib/calculators/list";

export const metadata: Metadata = {
  title: "Free wedding calculators",
  description: "Free wedding planning calculators: budget, drinks, tables, a day timeline and a family photo list. No sign-up.",
  alternates: { canonical: "/calculators" },
};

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
