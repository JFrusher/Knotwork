"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { ROLE_CAP, type PersonRecord } from "@/lib/accounts/store";
import { summarise } from "@/lib/model/content";
import { readSeating } from "@/lib/model/slices";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";

const dismissedKey = (weddingId: string) => `knotwork.partnerNudge.dismissed.${weddingId}`;
const GUESTS_WORTH_SHARING = 10;

/**
 * Once a kept wedding has real guests or a seated table, suggest inviting the partner.
 *
 * Sharing is the existing invite flow in Settings; this only points to it.
 * Hidden once both of the couple are on the wedding, or after "Not now".
 */
export function PartnerNudge() {
  const raw = useKnotworkStore((s) => s.raw);
  const doc = useKnotworkStore((s) => s.doc);
  const ready = useKnotworkStore((s) => s.status === "ready");
  const weddingId = useKnotworkStore((s) => s.weddingId);
  // null: not checked yet. Hidden until known, so it never flashes at a couple already two.
  const [alone, setAlone] = useState<boolean | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (!weddingId) return;
    setDismissed(localStorage.getItem(dismissedKey(weddingId)) !== null);
    let cancelled = false;
    fetch(`/api/accounts/members?wedding=${encodeURIComponent(weddingId)}`)
      .then((r) => r.json() as Promise<{ people?: PersonRecord[] }>)
      .then(({ people }) => {
        if (!cancelled && people) setAlone(people.filter((p) => p.role === "partner").length < ROLE_CAP.partner);
      });
    return () => {
      cancelled = true;
    };
  }, [weddingId]);

  if (!ready || !weddingId || alone !== true || dismissed || isExampleWedding(raw)) return null;
  const seated = Object.values(readSeating(doc).tables).some((t) => t.assignedGuestIds.some((g) => g !== null));
  if (!seated && summarise(raw).guests < GUESTS_WORTH_SHARING) return null;

  const notNow = () => {
    localStorage.setItem(dismissedKey(weddingId), new Date().toISOString());
    setDismissed(true);
  };

  return (
    <section
      aria-label="Invite your partner"
      className="mb-8 flex flex-col gap-3 rounded-lg border border-gold/50 bg-gold/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm text-charcoal">Planning this with someone? Invite your partner so you both see the same plan.</p>
      <div className="flex shrink-0 items-center gap-3">
        <Link
          href="/settings?tab=account"
          className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm font-medium text-charcoal transition hover:bg-gold/25"
        >
          Invite your partner
        </Link>
        <button type="button" onClick={notNow} className="min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal">
          Not now
        </button>
      </div>
    </section>
  );
}
