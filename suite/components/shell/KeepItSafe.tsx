"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { browserClient } from "@/lib/accounts/browserClient";
import { summarise, worthKeeping } from "@/lib/model/content";
import { isExampleWedding } from "@/lib/documents/mergeCloudDocument";

const DISMISSED = "knotwork.keepItSafe.dismissed";

/**
 * Once a wedding only in this browser holds real work, offer the account that keeps it.
 *
 * Asked then rather than up front: before there is anything to lose, an
 * account is a chore; after, it is the thing that stops a cleared browser
 * taking the guest list with it.
 */
export function KeepItSafe() {
  const client = browserClient();
  const raw = useKnotworkStore((s) => s.raw);
  const ready = useKnotworkStore((s) => s.status === "ready");
  const synced = useKnotworkStore((s) => s.weddingId !== null);
  // undefined: not checked yet. Hidden until both checks say so, so it never flashes.
  const [signedOut, setSignedOut] = useState<boolean | undefined>(undefined);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(localStorage.getItem(DISMISSED) !== null);
    if (!client) return;
    let cancelled = false;
    client.auth.getUser().then(({ data }) => {
      if (!cancelled) setSignedOut(data.user === null);
    });
    return () => {
      cancelled = true;
    };
  }, [client]);

  if (!client || !ready || synced || signedOut !== true || dismissed) return null;
  if (isExampleWedding(raw) || !worthKeeping(summarise(raw))) return null;

  const notNow = () => {
    localStorage.setItem(DISMISSED, new Date().toISOString());
    setDismissed(true);
  };

  return (
    <section
      aria-label="Keep your wedding"
      className="mb-8 flex flex-col gap-3 rounded-lg border border-gold/50 bg-gold/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-sm text-charcoal">
        Your wedding is only in this browser. Sign in to keep it safe and open it on your phone too. It stays free.
      </p>
      <div className="flex shrink-0 items-center gap-3">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center rounded border border-gold bg-gold/15 px-4 py-2 text-sm font-medium text-charcoal transition hover:bg-gold/25"
        >
          Sign in to keep it
        </Link>
        <button type="button" onClick={notNow} className="min-h-11 px-2 text-sm text-slate underline underline-offset-2 hover:text-charcoal">
          Not now
        </button>
      </div>
    </section>
  );
}
