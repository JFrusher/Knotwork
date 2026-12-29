"use client";

import { migrate } from "@jfrusher/knotwork";
import { useEffect, useState } from "react";
import { readSeating } from "@/lib/model/slices";
import { sharedRoom, sharedTables } from "@/lib/share/snapshot";
import { reportError } from "@/lib/sentry/report";
import { venuePageSchema, type VenuePage } from "@/lib/venues/page";

/** A layout as drawn. The page's schema has already dropped what a layout is not. */
export function drawLayout(room: VenuePage["layouts"][number]["room"]) {
  const seating = readSeating(migrate({ seating: room }));
  const tables = sharedTables(seating);
  const drawn = sharedRoom(seating);
  const pillars = Object.values(room.pillars ?? {}).flatMap((p) => (p ? [{ x: p.x, y: p.y, r: p.radiusUnits * drawn.pixelsPerUnit }] : []));
  const walls = Object.values(room.wallElements ?? {}).flatMap((w) => (w ? [w] : []));
  return { tables, room: { ...drawn, pillars, walls, animate: false, markSeat: false }, seats: tables.reduce((sum, table) => sum + table.capacity, 0) };
}

/** What a venue's link holds, or why it could not be opened. */
export function useVenuePage(token: string): { page: VenuePage | null; problem: string | null } {
  const [page, setPage] = useState<VenuePage | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const response = await fetch(`/api/venues/${token}`);
        if (!response.ok) {
          setProblem(response.status === 404 ? "This page is not showing just now. Check with the venue." : "This page could not be opened just now. Try again in a moment.");
          return;
        }
        const opened = venuePageSchema.parse(((await response.json()) as { page: unknown }).page);
        if (live) setPage(opened);
      } catch (cause) {
        reportError(cause, "opening a venue page");
        if (live) setProblem("This page could not be opened. Try again in a moment.");
      }
    })();
    return () => {
      live = false;
    };
  }, [token]);

  return { page, problem };
}
