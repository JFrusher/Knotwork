import Link from "next/link";

/**
 * A quiet line under a guest's or helper's page, for people about to plan their
 * own wedding. Below the result and small: they came for their table or their day.
 * `source` tells the analytics which kind of link brought the visitor on.
 */
export function PlanYourOwn({ source }: { source: "guest" | "helper" }) {
  return (
    <aside aria-label="Plan your own wedding" className="mx-auto mt-10 max-w-5xl px-4 text-center text-sm text-slate print:hidden">
      <p>
        Planning your own wedding?{" "}
        <Link href={`/?utm_source=${source}`} className="underline underline-offset-2 hover:text-charcoal">
          Knotwork is free, no account.
        </Link>
      </p>
    </aside>
  );
}
