"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { TextField } from "@/components/ui/controls";
import { BillSheet } from "@/components/weddings/BillSheet";
import { brandSchema, type Brand } from "@/lib/brand/brand";
import { localDay, longDate, todayIso } from "@/lib/dates";
import type { Bill } from "@/lib/planner/bills";

interface Shown {
  content: Bill;
  version: number;
  brand: Brand | null;
  acceptedName: string | null;
  acceptedAt: string | null;
}

/** A client's page: the quote, and a box for their name to accept it. */
export function QuoteAccept({ token }: { token: string }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/quote/${token}`);
    const body = (await response.json().catch(() => null)) as (Shown & { error?: string }) | null;
    if (!response.ok || !body?.content) return setProblem(body?.error ?? "The quote could not be loaded.");
    setShown({ ...body, brand: body.brand ? brandSchema.parse(body.brand) : null });
  }, [token]);

  useEffect(() => {
    void load().catch(() => setProblem("The quote could not be loaded."));
  }, [load]);

  async function accept(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    const response = await fetch(`/api/quote/${token}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, version: shown!.version }) }).catch(() => null);
    if (response?.ok) await load().catch(() => setProblem("Accepted. Reload the page to see it."));
    else setProblem(((await response?.json().catch(() => null)) as { error?: string } | null)?.error ?? "That was not sent. Check your connection and try again.");
    setBusy(false);
  }

  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="font-display text-2xl text-charcoal">Your quote</h1>
      {shown ? <BillSheet bill={shown.content} brand={shown.brand} /> : problem ? null : <p className="mt-3 text-sm">Loading…</p>}
      <div aria-live="polite">
        {shown?.acceptedAt ? (
          <p className="mt-4 text-sm text-charcoal">
            Accepted by {shown.acceptedName} on {longDate(localDay(new Date(shown.acceptedAt)))}. Thank you.
          </p>
        ) : shown && shown.content.due !== "" && shown.content.due < todayIso() ? (
          <p className="mt-4 text-sm text-charcoal">This quote has run out. Ask your planner for a new one.</p>
        ) : shown ? (
          <form onSubmit={(event) => void accept(event)} className="mt-4 space-y-2 print:hidden">
            <TextField label="Type your name to accept" autoComplete="name" value={name} onChange={setName} />
            <button type="submit" disabled={busy || !name.trim()} className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal disabled:opacity-40">
              Accept quote
            </button>
          </form>
        ) : null}
      </div>
      {problem ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {problem}
        </p>
      ) : null}
    </main>
  );
}
