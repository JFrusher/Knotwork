"use client";

import Link from "next/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { daysUntil, todayIso } from "@/lib/dates";

/** After the day: the way into the Wrapped. Nothing before it, so the page keeps to what is left to do. */
export function WrappedCard() {
  const date = useKnotworkStore((s) => s.doc.event.date);
  const ready = useKnotworkStore((s) => s.status === "ready");
  if (!ready || !date || daysUntil(date, todayIso()) >= 0) return null;
  return (
    <section aria-labelledby="wrapped-heading" className="mt-10 rounded-lg border-2 border-gold/60 bg-parchment px-5 py-4">
      <h2 id="wrapped-heading" className="text-lg text-charcoal">
        Congratulations
      </h2>
      <p className="mt-2 text-slate">Your wedding in a few big numbers, as pictures to post.</p>
      <Link href="/wrapped" className="mt-2 inline-flex min-h-11 items-center underline underline-offset-2 hover:text-charcoal">
        See your wedding, wrapped
      </Link>
    </section>
  );
}
