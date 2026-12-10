"use client";

import { useEffect, useState } from "react";
import { EYEBROW } from "@/components/ui/eyebrow";

/** Opt-in countdown emails. Not shown at all when this deployment cannot send them (501). */
export function CountdownEmails({ onNotice }: { onNotice: (text: string, tone: "ok" | "error") => void }) {
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/accounts/countdown")
      .then(async (response) => {
        if (response.status === 501) return;
        if (!response.ok) return onNotice("Could not load your countdown email setting. Reload to try again.", "error");
        setOn(((await response.json()) as { on: boolean }).on);
      })
      .catch(() => onNotice("Could not load your countdown email setting. Reload to try again.", "error"));
  }, [onNotice]);

  if (on === null) return null;

  async function toggle(next: boolean) {
    try {
      const response = await fetch("/api/accounts/countdown", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ on: next }) });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (response.ok) setOn(next);
      else onNotice(body?.error ?? "Could not change that.", "error");
    } catch {
      onNotice("Could not change that. Check your connection and try again.", "error");
    }
  }

  return (
    <section className="space-y-3 border-t border-charcoal/10 pt-6">
      <h2 className={`text-slate ${EYEBROW}`}>Countdown emails</h2>
      <label className="flex items-start gap-3 text-sm text-slate">
        <input type="checkbox" checked={on} onChange={(event) => void toggle(event.target.checked)} className="mt-1" />
        <span>
          Email me at 90, 60, 30, 14 and 7 days to go, with how many things are left and where to start. Only counts and
          step names are in it, never names or notes. Every email has a one-click link to stop.
        </span>
      </label>
    </section>
  );
}
