"use client";

import { useEffect, useState } from "react";
import { migrate } from "@jfrusher/knotwork";
import { fetchHistory, fetchHistoryDocument } from "@/lib/documents/cloudSync";
import { changes } from "@/lib/assistant/since";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";

// shortcut: "last here" is kept per device, so another device counts as a fresh visit; move it to the account if that matters.
const seenKey = (weddingId: string) => `charis:seen:${weddingId}`;

/**
 * What changed since this person last opened Charis, partner's changes and all:
 * the saved version from then against the wedding now. Nothing is sent to her.
 */
export function SinceLast() {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [since, setSince] = useState<{ lines: string[]; partner: boolean } | null>(null);

  useEffect(() => {
    if (!weddingId) return;
    const last = localStorage.getItem(seenKey(weddingId));
    localStorage.setItem(seenKey(weddingId), new Date().toISOString());
    if (!last) return;
    let gone = false;
    void (async () => {
      const entries = await fetchHistory(weddingId); // newest first
      const at = entries.findIndex((entry) => entry.savedAt <= last);
      // Nothing saved since, or nothing saved from before: nothing to compare.
      if (at <= 0) return;
      const before = migrate(await fetchHistoryDocument(weddingId, entries[at]!.id));
      if (!gone) setSince({ lines: changes(before, useKnotworkStore.getState().doc), partner: entries.slice(0, at).some((entry) => !entry.yours) });
    })().catch(() => undefined);
    return () => {
      gone = true;
    };
    // Once per opening: the doc changing while she is open is not a new visit.
  }, [weddingId]);

  if (!since || since.lines.length === 0) return null;
  return (
    <div className="mt-4 rounded-2xl border border-gold/30 bg-white/50 px-3.5 py-2.5 text-sm text-charcoal">
      <div className="text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase">{since.partner ? "Since you were last here, with your partner" : "Since you were last here"}</div>
      <ul className="mt-1 space-y-0.5">
        {since.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
