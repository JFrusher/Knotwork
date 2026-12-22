"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { useGuestLink } from "@/lib/share/guestLink";
import { readSeating } from "@/lib/model/slices";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";

const dismissedKey = (weddingId: string) => `knotwork.guestLinkNudge.dismissed.${weddingId}`;

/**
 * Once a kept wedding has somebody seated, say the guest link exists.
 *
 * Publishing is the panel in Settings; this only points to it. Hidden once a
 * link is published, or after "Not now".
 */
export function GuestLinkNudge() {
  const raw = useKnotworkStore((s) => s.raw);
  const doc = useKnotworkStore((s) => s.doc);
  const ready = useKnotworkStore((s) => s.status === "ready");
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const link = useGuestLink((s) => s.link);
  // Hidden until read, so it never flashes at a couple who said "Not now".
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    if (weddingId) setDismissed(localStorage.getItem(dismissedKey(weddingId)) !== null);
  }, [weddingId]);

  // `null` is "read, and there is none": until then it could be hiding a published link.
  if (!ready || !weddingId || link !== null || dismissed || isExampleWedding(raw)) return null;
  if (!Object.values(readSeating(doc).tables).some((t) => t.assignedGuestIds.some((g) => g !== null))) return null;

  const notNow = () => {
    localStorage.setItem(dismissedKey(weddingId), new Date().toISOString());
    setDismissed(true);
  };

  return (
    <section
      aria-label="Share a seat finder with your guests"
      className="mb-8 flex flex-col gap-3 rounded-lg border border-gold/50 bg-gold/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm text-charcoal">
        Your guests can look up their own table and seat, and watch the room zoom to it, from one link. Names and table numbers only.
      </p>
      <div className="flex shrink-0 items-center gap-3">
        <Link
          href="/settings?tab=account#guest-link"
          className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm font-medium text-charcoal transition hover:bg-gold/25"
        >
          Make a guest link
        </Link>
        <button type="button" onClick={notNow} className="min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal">
          Not now
        </button>
      </div>
    </section>
  );
}
