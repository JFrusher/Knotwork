import type { Metadata } from "next";
import { JsonLd, calculator } from "@/components/seo/JsonLd";
import Link from "next/link";
import { CalculatorFrame } from "@/components/calculators/CalculatorFrame";
import { TimelineApp } from "@/app/(app)/(tools)/timeline/TimelineClient";
import { LandscapeGate } from "@/components/shell/LandscapeGate";
import { charisAvailable } from "@/lib/env";

export const metadata: Metadata = {
  title: "Wedding day timeline template",
  description: "A whole wedding day timed from your ceremony, in a timeline you can drag about: photos, dinner, speeches, first dance. Free, no sign-up.",
  alternates: { canonical: "/calculators/timeline" },
};

/** The real tool, with a line for search engines above it: whatever is worked out here is already the start of a wedding. */
export default function TimelineCalculatorPage() {
  return (
    <>
      <JsonLd data={calculator("Wedding day timeline template", "A whole wedding day timed from your ceremony, in a timeline you can drag about: photos, dinner, speeches, first dance. Free, no sign-up.", "/calculators/timeline")} />
      <div className="mx-auto max-w-5xl px-4 pt-10 sm:px-6">
        <h1 className="text-3xl">Wedding day timeline template</h1>
        <p className="mt-3 max-w-2xl text-slate">
          Say when the ceremony starts and the whole day is timed the usual way. Then drag anything about, and see what collides.{" "}
          <Link href="/blog/a-wedding-day-timeline-you-can-move" className="underline underline-offset-2 hover:text-charcoal">
            Guide: a timeline you can move
          </Link>
          .
        </p>
      </div>
      <CalculatorFrame calculator="timeline" charis={charisAvailable()}>
        <LandscapeGate tool="/timeline">
          <TimelineApp />
        </LandscapeGate>
      </CalculatorFrame>
    </>
  );
}
