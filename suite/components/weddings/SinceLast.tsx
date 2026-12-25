"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import type { WeddingListing } from "@/lib/accounts/handlers";
import { localDay, longDate } from "@/lib/dates";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type Counts = Record<string, number>;

/** What moved across a planner's weddings since they last said they had seen it. Kept per browser. */
export function SinceLast({ account, weddings }: { account: string; weddings: WeddingListing[] }) {
  const key = `knotwork:planner-seen:${account}`;
  const [since, setSince] = useState<string | null>(null);
  const [news, setNews] = useState<{ replies: Counts; confirmations: Counts; changed: string[] }>();
  const [problem, setProblem] = useState("");

  useEffect(() => {
    // The first visit starts the clock: there is nothing to compare with yet.
    const seen = localStorage.getItem(key) ?? new Date().toISOString();
    localStorage.setItem(key, seen);
    setSince(seen);
  }, [key]);

  useEffect(() => {
    if (!since) return;
    void (async () => {
      const response = await fetch(`/api/planner/news?account=${encodeURIComponent(account)}&since=${encodeURIComponent(since)}`);
      const body = (await response.json().catch(() => null)) as { replies?: Counts; confirmations?: Counts; changed?: string[]; error?: string } | null;
      if (!response.ok || !body?.replies || !body.confirmations || !body.changed) return setProblem(body?.error ?? "What is new could not be loaded.");
      setProblem("");
      setNews({ replies: body.replies, confirmations: body.confirmations, changed: body.changed });
    })().catch(() => setProblem("What is new could not be loaded."));
  }, [account, since]);

  if (problem) return <p role="alert" className="text-sm text-danger">{problem}</p>;
  if (!since || !news) return null;
  const rows = weddings.flatMap((w) => {
    const replies = news.replies[w.weddingId] ?? 0;
    const confirmed = news.confirmations[w.weddingId] ?? 0;
    const said = [
      replies ? plural(replies, "guest reply", "guest replies") : "",
      confirmed ? plural(confirmed, "supplier confirmation", "supplier confirmations") : "",
      news.changed.includes(w.weddingId) ? "someone else changed the plan" : "",
    ].filter(Boolean);
    return said.length > 0 ? [{ id: w.weddingId, who: w.names || "A wedding with no names yet", said: said.join(", ") }] : [];
  });
  if (rows.length === 0) return null;

  function seen() {
    const now = new Date().toISOString();
    localStorage.setItem(key, now);
    setNews(undefined);
    setSince(now);
  }

  return (
    <section aria-label="Since you last looked" className="rounded-lg border border-charcoal/10 p-4">
      <h2 className="font-display text-xl text-charcoal">Since you last looked</h2>
      <p className="text-sm text-slate">Since {longDate(localDay(new Date(since)))}.</p>
      <ul className="mt-2 space-y-1 text-sm text-charcoal">
        {rows.map((row) => (
          <li key={row.id}>
            {row.who}: {row.said}.
          </li>
        ))}
      </ul>
      <div className="mt-3">
        <Button onClick={seen}>Mark as seen</Button>
      </div>
    </section>
  );
}
