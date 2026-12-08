import type { Metadata } from "next";
import { TimelineTemplate } from "@/components/calculators/Calculators";

export const metadata: Metadata = {
  title: "Wedding day timeline template",
  description: "A wedding day timeline from your ceremony time: getting ready, photos, dinner, speeches, first dance and the last song.",
  alternates: { canonical: "/calculators/timeline" },
};

/** Outside the app's route group, like the drinks calculator: no wedding, no account, and a search engine finds a working page. */
export default function TimelineTemplatePage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl">Wedding day timeline template</h1>
      <p className="mt-4 max-w-2xl text-slate">Pick when the ceremony starts and get a whole day, timed the usual way. Move any moment once it is in your wedding. Nothing you type is kept or sent anywhere.</p>
      <TimelineTemplate />
    </main>
  );
}
