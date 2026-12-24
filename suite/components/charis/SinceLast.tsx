"use client";

import { useEffect, useState } from "react";
import { migrate } from "@jfrusher/knotwork";
import { fetchHistory, fetchHistoryDocument } from "@/lib/documents/cloudSync";
import { changes } from "@/lib/assistant/since";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { browserClient } from "@/lib/accounts/browserClient";
import { reportError } from "@/lib/sentry/report";

interface Since {
  lines: string[];
  partner: boolean;
}

/** One answer for each place and wedding while the page is loaded: coming back to the front page is not a new visit. */
const asked = new Map<string, Promise<Since | null>>();

async function compare(seenKey: string, weddingId: string): Promise<Since | null> {
  const client = browserClient()!;
  const { data } = await client.auth.getUser();
  if (!data.user) return null;
  const seen = (data.user.user_metadata[seenKey] ?? {}) as Record<string, string>;
  const last = seen[weddingId];
  const now = new Date().toISOString();
  let found: Since | null = null;
  const entries = last ? await fetchHistory(weddingId) : []; // newest first
  const at = entries.findIndex((entry) => entry.savedAt <= last!);
  // Nothing saved since, or nothing saved from before: nothing to compare.
  if (at > 0) {
    const before = migrate(await fetchHistoryDocument(weddingId, entries[at]!.id));
    found = { lines: changes(before, useKnotworkStore.getState().doc), partner: entries.slice(0, at).some((entry) => !entry.yours) };
  }
  // Marked as seen only once it has been worked out: a failed look is taken again.
  const { error } = await client.auth.updateUser({ data: { [seenKey]: { ...seen, [weddingId]: now } } });
  if (error) throw error;
  return found;
}

/**
 * What changed since this person last looked, partner's changes and all: the
 * saved version from then against the wedding now. Charis and the front page
 * each keep their own last look, on the account, so every device agrees. The
 * front page speaks only when the partner has changed something.
 */
export function SinceLast({ seenKey = "charisSeen", partnerOnly = false }: { seenKey?: "charisSeen" | "frontSeen"; partnerOnly?: boolean }) {
  const weddingId = useKnotworkStore((s) => s.weddingId);
  const [since, setSince] = useState<Since | null>(null);
  // Not before this device holds what the account does: a partner's changes would be missed, and marked seen.
  const inStep = useKnotworkStore((s) => s.cloudStatus === "idle");

  useEffect(() => {
    if (!weddingId || !inStep || !browserClient()) return;
    let gone = false;
    const key = `${seenKey}:${weddingId}`;
    const answer = asked.get(key) ?? compare(seenKey, weddingId);
    asked.set(key, answer);
    answer
      .then((found) => !gone && setSince(found))
      .catch((error: unknown) => {
        asked.delete(key);
        reportError(error, "since you were last here");
      });
    return () => {
      gone = true;
    };
  }, [weddingId, seenKey, inStep]);

  if (!since || since.lines.length === 0 || (partnerOnly && !since.partner)) return null;
  return (
    <div className="mt-4 rounded-2xl border border-gold/30 bg-white/50 px-3.5 py-2.5 text-sm text-charcoal">
      <div className="text-[0.65rem] tracking-[0.14em] text-slate/80 uppercase">{since.partner ? "Since you were last here, with others' changes" : "Since you were last here"}</div>
      <ul className="mt-1 space-y-0.5">
        {since.lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
