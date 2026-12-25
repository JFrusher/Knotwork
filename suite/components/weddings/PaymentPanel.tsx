"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Button, TextArea, TextField } from "@/components/ui/controls";
import { SlideOver } from "@/components/ui/SlideOver";
import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";
import type { Payment } from "@/lib/planner/bills";

/** How a planner is paid: typed once, copied onto each new invoice. */
export function PaymentPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  // Escape or a click outside would drop what was typed; Discard changes says so first.
  const [locked, setLocked] = useState(false);
  return (
    <SlideOver open={open} onClose={onClose} labelledBy="payment-title" locked={locked}>
      {open ? <PaymentForm onClose={onClose} onLock={setLocked} /> : null}
    </SlideOver>
  );
}

function PaymentForm({ onClose, onLock }: { onClose: () => void; onLock: (locked: boolean) => void }) {
  /** Undefined until read: saving before then would overwrite what is kept. */
  const [payment, setPayment] = useState<Payment>();
  const [kept, setKept] = useState<Payment>();
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const dirty = payment !== kept;
  useEffect(() => {
    onLock(dirty || busy);
    return () => onLock(false);
  }, [dirty, busy, onLock]);
  useWarnBeforeLeaving(dirty);

  useEffect(() => {
    void (async () => {
      const response = await fetch("/api/planner/payment");
      const body = (await response.json().catch(() => null)) as { payment?: Payment; account?: string; error?: string } | null;
      if (!response.ok || !body?.payment) return setProblem(body?.error ?? "Your payment details could not be loaded.");
      setAccount(body.account!);
      setPayment(body.payment);
      setKept(body.payment);
    })().catch(() => setProblem("Your payment details could not be loaded."));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    const response = await fetch("/api/planner/payment", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ account, payment }),
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) return onClose();
    setProblem(((await response?.json().catch(() => null)) as { error?: string } | null)?.error ?? "That was not saved.");
  }

  return (
    <form onSubmit={(event) => void save(event)} className="p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 id="payment-title" className="font-display text-2xl text-charcoal">
          Your payment details
        </h2>
        <Button icon={X} disabled={busy} onClick={onClose}>
          {dirty ? "Discard changes" : <span className="sr-only">Close</span>}
        </Button>
      </div>
      <p className="mt-1 text-sm">These go on each new invoice, where you can still change them. Invoices already written stay as they are.</p>
      {payment ? (
        <fieldset disabled={busy} className="mt-4 space-y-3">
          <TextArea label="Bank details and terms" value={payment.details} onChange={(details) => setPayment({ ...payment, details })} rows={5} />
          <TextField label="Payment link (starts https://)" type="url" value={payment.link} onChange={(link) => setPayment({ ...payment, link })} />
          <button type="submit" className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal transition hover:bg-gold/25">
            Save
          </button>
        </fieldset>
      ) : problem ? null : (
        <p className="mt-4 text-sm text-slate">Loading…</p>
      )}
      {problem ? <p role="alert" className="mt-3 text-sm text-danger">{problem}</p> : null}
    </form>
  );
}
