"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/controls";
import { longDate } from "@/lib/dates";
import { newClient, type Client } from "@/lib/planner/clients";
import type { Enquiry } from "@/lib/planner/page";

type Waiting = Enquiry & { id: string };

/** Enquiries from the planner's page, each with whether the day is free, to add to their list or remove. */
export function Enquiries({ taken, onAdd }: { taken: (date: string) => string[]; onAdd: (client: Client) => Promise<unknown> }) {
  const [held, setHeld] = useState<{ account: string; enquiries: Waiting[] }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/planner/page");
    const body = (await response.json().catch(() => null)) as { account?: string; enquiries?: Waiting[]; error?: string } | null;
    if (!response.ok || !body?.enquiries) return setProblem(body?.error ?? "Your enquiries could not be loaded.");
    setHeld({ account: body.account!, enquiries: body.enquiries });
  }, []);

  useEffect(() => {
    void load().catch(() => setProblem("Your enquiries could not be loaded."));
  }, [load]);

  async function deal(one: Waiting, keep: boolean) {
    setBusy(true);
    setProblem("");
    try {
      if (keep) {
        const client = newClient(null, one.names);
        const notes = [one.venue && `Venue or area: ${one.venue}`, one.message].filter(Boolean).join("\n");
        await onAdd({ ...client, content: { ...client.content, date: one.date, contact: one.contact, notes } });
      }
      const response = await fetch("/api/planner/page", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ account: held!.account, kind: "enquiry", id: one.id }) });
      if (!response.ok) throw new Error("That enquiry could not be removed.");
      await load();
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  if (problem && !held) return <p role="alert" className="text-sm text-danger">{problem}</p>;
  if (!held || held.enquiries.length === 0) return null;
  return (
    <section aria-label="New from your page" className="rounded-lg border border-charcoal/10 p-4 text-sm text-charcoal">
      <h2 className="font-display text-xl">New from your page</h2>
      <ul className="mt-2 divide-y divide-charcoal/10">
        {held.enquiries.map((one) => {
          const busyWith = one.date ? taken(one.date) : [];
          return (
            <li key={one.id} className="space-y-1 py-2">
              <p className="font-medium">{one.names}</p>
              <p>
                {one.date ? `${longDate(one.date)}: ${busyWith.length > 0 ? `you already have ${busyWith.join(" and ")}` : "you are free"}` : "No date yet"}
              </p>
              <p className="whitespace-pre-line text-slate [overflow-wrap:anywhere]">{[one.contact, one.venue, one.message].filter(Boolean).join("\n")}</p>
              <div className="flex gap-2">
                <Button disabled={busy} onClick={() => void deal(one, true)}>
                  Add to your list
                </Button>
                <Button tone="danger" disabled={busy} onClick={() => void deal(one, false)}>
                  Remove
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {problem ? <p role="alert" className="text-danger">{problem}</p> : null}
    </section>
  );
}
