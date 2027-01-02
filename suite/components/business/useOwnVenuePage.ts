"use client";

import { useEffect, useState } from "react";
import { reportError } from "@/lib/sentry/report";
import { venuePageSchema, type VenuePage } from "@/lib/venues/page";

/** The venue's own page, to check bookings against. `undefined` while it loads, null where there is none yet. */
export function useOwnVenuePage() {
  const [page, setPage] = useState<VenuePage | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/venues")
      .then(async (response) => {
        // Signed out since the server drew the screen: what is around this says so.
        if (response.status === 401) return;
        if (!response.ok) throw new Error(`venue page: ${response.status}`);
        const body = (await response.json()) as { page: { content: unknown } | null };
        setPage(body.page ? venuePageSchema.parse(body.page.content) : null);
      })
      .catch((cause: unknown) => {
        reportError(cause, "loading a venue page for its bookings");
        setProblem("Your venue page could not be loaded, so nothing is checked against your tables. Reload to try again.");
      });
  }, []);

  return { page, problem };
}
