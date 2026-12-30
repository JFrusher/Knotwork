"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/accounts/browserClient";
import { liveOrigin } from "@/lib/moved";
import { reportError } from "@/lib/sentry/report";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

/** Whether this account was marked a venue's at sign-up; null until known. */
function useVenueAccount(): boolean | null {
  const [venue, setVenue] = useState<boolean | null>(() => (browserClient() ? null : false));
  useEffect(() => {
    void browserClient()
      ?.auth.getSession()
      .then(({ data }) => setVenue(data.session?.user.user_metadata.venue === true))
      .catch((error) => reportError(error, "asking whether this account is a venue's"));
  }, []);
  return venue;
}

/** A couple asking their venue to make a venue page. It opens their own email: Knotwork sends and keeps nothing. */
export function AskVenue({ className }: { className?: string }) {
  // Already checking against a venue's tables: nothing left to ask for.
  const connected = useKnotworkStore((s) => Boolean((s.raw["seating"] as { venueStock?: unknown } | undefined)?.venueStock));
  const names = useKnotworkStore((s) => s.doc.event.coupleNames);
  const venue = useVenueAccount();
  // A venue has no venue to write to.
  if (connected || venue !== false) return null;

  const subject = "Your tables and layouts, for our seating plan";
  const body = [
    "Hello,",
    "We are planning our seating with Knotwork, which is free. A venue can put its table sizes and layouts on one link there, so we would plan with the tables you really have.",
    `Would you make a page for your venue?\r\n${liveOrigin()}/venues`,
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

/** On a venue's account: the way from the room it is drawing back to its page. */
export function BackToVenue({ className }: { className?: string }) {
  if (!useVenueAccount()) return null;
  return (
    <p className={className}>
      <Link href="/your-venue" className="inline-flex min-h-11 items-center underline">
        Add this room to your venue page
      </Link>
    </p>
  );
}
