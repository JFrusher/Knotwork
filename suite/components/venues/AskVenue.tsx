"use client";

import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/** A couple asking their venue to make a venue page. It opens their own email: Knotwork sends and keeps nothing. */
export function AskVenue({ className }: { className?: string }) {
  // Already checking against a venue's tables: nothing left to ask for.
  const connected = useKnotworkStore((s) => Boolean((s.raw["seating"] as { venueStock?: unknown } | undefined)?.venueStock));
  const names = useKnotworkStore((s) => s.doc.event.coupleNames);
  if (connected) return null;

  const subject = "Your tables and layouts, for our seating plan";
  const body = [
    "Hello,",
    "We are planning our seating with Knotwork, which is free. A venue can put its table sizes and layouts on one link there, so we would plan with the tables you really have.",
    `Would you make a page for your venue?\r\n${window.location.origin}/venues`,
    ["Thank you", names].filter(Boolean).join(",\r\n"),
  ].join("\r\n\r\n");

  return (
    <p className={className}>
      <a href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`} className="inline-flex min-h-11 items-center underline">
        Ask your venue for their tables
      </a>
    </p>
  );
}
