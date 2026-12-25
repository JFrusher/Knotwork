"use client";

import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Printer, X } from "lucide-react";
import { BillSheet } from "@/components/weddings/BillSheet";
import { QuoteLink } from "@/components/weddings/QuoteLink";
import { Button, Check, NumberField, TextArea, TextField } from "@/components/ui/controls";
import { useConfirm } from "@/components/ui/Confirm";
import { usePalette } from "@/components/shell/CommandPalette";
import { readBrand, type Brand } from "@/lib/brand/brand";
import { chaseMailto, type Bill } from "@/lib/planner/bills";
import { todayIso } from "@/lib/dates";
import { useWarnBeforeLeaving } from "@/lib/useWarnBeforeLeaving";

interface Loaded {
  account: string;
  id: string;
  version: number;
  /** How to reach the client, from their record. */
  contact: string;
  content: Bill;
}

/** One quote or invoice: the form is for the screen, the sheet under it is what prints. */
export default function BillPage() {
  const { id } = useParams<{ id: string }>();
  const confirm = useConfirm();
  const [saved, setSaved] = useState<Loaded | null>(null);
  const [bill, setBill] = useState<Bill | null>(null);
  const [brand, setBrand] = useState<Brand | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const dirty = saved !== null && bill !== saved.content;
  useWarnBeforeLeaving(dirty);
  // The name a saved PDF is offered under.
  useEffect(() => {
    if (saved) document.title = `${saved.content.kind === "quote" ? "Quote" : "Invoice"} ${saved.content.number}`;
  }, [saved]);
  // The header's links and Ctrl+K change page without unloading, so nothing would ask: make them load it.
  useEffect(() => {
    if (!dirty) return;
    usePalette.setState({ fullLoad: true });
    const reload = (event: MouseEvent) => {
      const link = (event.target as Element).closest("a[href]");
      if (!link || link.getAttribute("target") || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      event.stopPropagation();
      window.location.assign(link.getAttribute("href")!);
    };
    document.addEventListener("click", reload, true);
    return () => {
      usePalette.setState({ fullLoad: false });
      document.removeEventListener("click", reload, true);
    };
  }, [dirty]);

  useEffect(() => {
    void (async () => {
      const response = await fetch(`/api/planner/bills?id=${id}`);
      const body = (await response.json().catch(() => null)) as (Loaded & { error?: string }) | null;
      if (!response.ok || !body?.content) return setProblem(body?.error ?? "That could not be loaded.");
      setBrand((await readBrand()).brand);
      setSaved(body);
      setBill(body.content);
    })().catch((cause: unknown) => setProblem(cause instanceof Error ? cause.message : "That could not be loaded."));
  }, [id]);

  async function send(method: "PUT" | "DELETE", extra: object): Promise<{ version?: number } | null> {
    setBusy(true);
    setProblem("");
    const response = await fetch("/api/planner/bills", {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ account: saved!.account, id, version: saved!.version, ...extra }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as { version?: number; error?: string } | null;
    setBusy(false);
    if (response?.ok) return body;
    setProblem(body?.error ?? "That could not be saved. Check your connection and try again.");
    return null;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const reply = await send("PUT", { content: bill });
    if (reply?.version) setSaved({ ...saved!, version: reply.version, content: bill! });
  }

  async function remove() {
    const yes = await confirm({ title: `Delete this ${bill!.kind}?`, body: "It cannot be brought back.", action: "Delete", tone: "danger" });
    if (!yes || !(await send("DELETE", {}))) return;
    // Nothing left to warn about leaving.
    flushSync(() => setBill(saved!.content));
    window.location.assign("/weddings");
  }

  /** Only from a saved quote: what is copied is what the server holds. */
  async function invoiceFromQuote() {
    setBusy(true);
    setProblem("");
    const response = await fetch("/api/planner/bills", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ account: saved!.account, from: id, date: todayIso() }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as { id?: string; error?: string } | null;
    if (response?.ok && body?.id) return window.location.assign(`/weddings/bill/${body.id}`);
    setProblem(body?.error ?? "The invoice could not be made.");
    setBusy(false);
  }

  const back = (
    // A full load, so unsaved work is asked about on the way out.
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a href="/weddings" className="text-sm text-charcoal underline print:hidden">
      Back to your weddings
    </a>
  );
  if (!bill) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        {back}
        <h1 className="mt-3 font-display text-2xl text-charcoal">Quote or invoice</h1>
        {problem ? <p role="alert" className="mt-3 text-sm text-danger">{problem}</p> : <p className="mt-3 text-sm">Loading…</p>}
      </div>
    );
  }

  const title = bill.kind === "quote" ? "Quote" : "Invoice";
  const late = bill.kind === "invoice" && !bill.paid && bill.due !== "" && bill.due < todayIso();
  const set = <K extends keyof Bill>(key: K, value: Bill[K]) => setBill({ ...bill, [key]: value });
  const line = (at: number, next: Bill["lines"][number]) => set("lines", bill.lines.map((l, i) => (i === at ? next : l)));

  return (
    <div className="mx-auto max-w-2xl p-6">
      {back}
      <form onSubmit={(event) => void save(event)} className="mt-3 space-y-3 print:hidden">
        <h1 className="font-display text-2xl text-charcoal">
          {title} {bill.number}
        </h1>
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField label="Number" value={bill.number} onChange={(v) => set("number", v)} />
          <TextField label="Date" type="date" value={bill.date} onChange={(v) => set("date", v)} />
          <TextField label={bill.kind === "quote" ? "Good until" : "Pay by"} type="date" value={bill.due} onChange={(v) => set("due", v)} />
        </div>
        <TextArea label="To (names and address)" value={bill.to} onChange={(v) => set("to", v)} />
        <ul className="space-y-2">
          {bill.lines.map((item, at) => (
            <li key={at} className="grid grid-cols-[1fr_8rem_auto] items-end gap-2">
              <TextField label={`Line ${at + 1}`} value={item.text} onChange={(text) => line(at, { ...item, text })} />
              <NumberField label="Amount (£)" step={0.01} value={item.amount} onChange={(amount) => line(at, { ...item, amount })} />
              <Button icon={X} title={`Remove line ${at + 1}`} onClick={() => set("lines", bill.lines.filter((_, i) => i !== at))}>
                <span className="sr-only">Remove line {at + 1}</span>
              </Button>
            </li>
          ))}
        </ul>
        <Button disabled={bill.lines.length >= 50} onClick={() => set("lines", [...bill.lines, { text: "", amount: 0 }])}>
          Add a line
        </Button>
        <NumberField label="VAT % (0 if you are not registered)" min={0} max={100} step={0.01} value={bill.vat} onChange={(v) => set("vat", v)} />
        <NumberField label="Deposit (£, 0 for none)" min={0} step={0.01} value={bill.deposit} onChange={(v) => set("deposit", v)} />
        <TextArea label="Notes (how to pay, your VAT number, terms)" value={bill.notes} onChange={(v) => set("notes", v)} />
        {bill.kind === "invoice" ? <TextField label="Payment link (starts https://)" type="url" value={bill.payLink} onChange={(v) => set("payLink", v)} /> : null}
        {bill.kind === "invoice" ? <Check label="Paid" checked={bill.paid} onChange={(v) => set("paid", v)} /> : null}
        {problem ? <p role="alert" className="text-sm text-danger">{problem}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || !dirty} className="rounded border border-gold bg-gold/15 px-3 py-1.5 text-sm text-charcoal disabled:opacity-40">
            {dirty ? "Save" : "Saved"}
          </button>
          <Button icon={Printer} disabled={dirty} onClick={() => window.print()}>
            Print or save as PDF
          </Button>
          {bill.kind === "quote" ? (
            <Button disabled={busy || dirty} onClick={() => void invoiceFromQuote()}>
              Make an invoice from this quote
            </Button>
          ) : null}
          {late && !dirty ? (
            <a href={chaseMailto(bill, saved!.contact)} className="rounded border border-charcoal/15 bg-parchment px-3 py-1.5 text-sm text-charcoal transition hover:border-gold">
              Chase by email
            </a>
          ) : null}
          <Button tone="danger" disabled={busy} onClick={() => void remove()}>
            Delete
          </Button>
        </div>
      </form>

      {saved!.content.kind === "quote" ? <QuoteLink account={saved!.account} id={id} version={saved!.version} unsaved={dirty} /> : null}
      <BillSheet bill={bill} brand={brand} />
    </div>
  );
}
