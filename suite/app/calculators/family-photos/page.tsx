import type { Metadata } from "next";
import { JsonLd, calculator } from "@/components/seo/JsonLd";
import Link from "next/link";
import { CalculatorFrame } from "@/components/calculators/CalculatorFrame";
import { GroupShotsClient } from "@/app/(app)/group-shots/GroupShotsClient";
import { charisAvailable } from "@/lib/env";

export const metadata: Metadata = {
  title: "Wedding family photo list",
  description: "A family photo shot list for your wedding, in the order that lets relatives leave once they are done. Free, no sign-up.",
  alternates: { canonical: "/calculators/family-photos" },
};

/** The real tool, with a line for search engines above it: whatever is worked out here is already the start of a wedding. */
export default function FamilyPhotosCalculatorPage() {
  return (
    <>
      <JsonLd data={calculator("Wedding family photo list", "A family photo shot list for your wedding, in the order that lets relatives leave once they are done. Free, no sign-up.", "/calculators/family-photos")} />
      <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
        <h1 className="text-3xl">Wedding family photo list</h1>
        <p className="mt-3 max-w-2xl text-slate">
          Tick who is in each family and get the group shots in a good order: each family on its own first, everyone last. Add your guests later and pick who is in each.{" "}
          <Link href="/blog/the-family-photo-list" className="underline underline-offset-2 hover:text-charcoal">
            Guide: the family photo list
          </Link>
          .
        </p>
      </div>
      <CalculatorFrame calculator="photos" charis={charisAvailable()}>
        <GroupShotsClient />
      </CalculatorFrame>
    </>
  );
}
