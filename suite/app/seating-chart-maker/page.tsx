import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd, calculator } from "@/components/seo/JsonLd";
import { SeatingDemo } from "@/components/seating-chart/SeatingDemo";

const description = "A free wedding seating chart maker. Paste your guest list, see the tables laid out in seconds, then move them around. No account, nothing uploaded.";

export const metadata: Metadata = {
  title: "Free wedding seating chart maker",
  description,
  alternates: { canonical: "/seating-chart-maker" },
};

/** The one indexable page for the seating tool, which is an application a crawler would find empty. */
export default function SeatingChartMakerPage() {
  return (
    <>
      <JsonLd data={calculator("Wedding seating chart maker", description, "/seating-chart-maker")} />
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="text-3xl sm:text-4xl">Free wedding seating chart maker</h1>
        <p className="mt-4 max-w-2xl text-lg text-slate">
          Knotwork started because a seating plan in Excel was painful: there was no way to see the room. Paste your guest list and see it as tables, then move them around a real floor plan. No account, and your list stays in this browser.
        </p>
        <SeatingDemo />
        <section aria-labelledby="after" className="mt-10">
          <h2 id="after" className="text-xl text-charcoal">
            Once they are seated
          </h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-slate">
            <li>Drag guests between tables and chairs, and keep people who must not sit together apart.</li>
            <li>Print place cards that already know each guest&rsquo;s table.</li>
            <li>
              Import a list from Joy, Zola, The Knot or a CSV on the <Link href="/guests" className="underline underline-offset-2 hover:text-gold">guest list page</Link>.
            </li>
          </ul>
        </section>
        <p className="mt-6 text-slate">
          Rather start on paper? Take a <Link href="/seating-plan-templates" className="underline underline-offset-2 hover:text-gold">printable template</Link>.
        </p>
      </div>
    </>
  );
}
