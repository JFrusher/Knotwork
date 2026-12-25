"use client";

import { useEffect, useState } from "react";
import { Button, Panel } from "@/components/ui/controls";
import { money, type Bill } from "@/lib/planner/bills";
import { todayIso } from "@/lib/dates";

interface Row {
  id: string;
  kind: Bill["kind"];
  number: string;
  paid: boolean;
  accepted: boolean;
  total: number;
}

/** The quotes and invoices for one client, each opening on its own page to edit and print. */
export function ClientBills({ clientId, account, name, unsaved }: { clientId: string; account: string; name: string; unsaved: boolean }) {
  const [bills, setBills] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    void (async () => {
      const response = await fetch(`/api/planner/bills?client=${clientId}`);
      const body = (await response.json().catch(() => null)) as { bills?: Row[]; error?: string } | null;
      if (!response.ok || !body?.bills) return setProblem(body?.error ?? "Their quotes and invoices could not be loaded.");
      setBills(body.bills);
    })().catch(() => setProblem("Their quotes and invoices could not be loaded."));
  }, [clientId]);

  async function start(kind: Bill["kind"]) {
    setBusy(true);
    setProblem("");
    const response = await fetch("/api/planner/bills", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ account, client: clientId, kind, date: todayIso(), to: name }),
    }).catch(() => null);
    const body = (await response?.json().catch(() => null)) as { id?: string; error?: string } | null;
    if (response?.ok && body?.id) return window.location.assign(`/weddings/bill/${body.id}`);
    setProblem(body?.error ?? "That could not be started.");
    setBusy(false);
  }

  return (
    <Panel title="Quotes and invoices">
      <ul className="space-y-1 text-sm">
        {bills?.map((bill) => (
          <li key={bill.id}>
            {/* A full load, so unsaved changes to the record are asked about. */}
            <a href={`/weddings/bill/${bill.id}`} className="text-charcoal underline">
              {bill.kind === "quote" ? "Quote" : "Invoice"} {bill.number}
            </a>{" "}
            {money(bill.total)}
            {bill.paid ? ", paid" : ""}
            {bill.accepted ? ", accepted" : ""}
          </li>
        ))}
      </ul>
      {bills?.length === 0 ? <p className="text-sm">None yet.</p> : null}
      <div className="mt-3 flex gap-2">
        <Button disabled={busy || bills === null || unsaved} onClick={() => void start("quote")}>
          New quote
        </Button>
        <Button disabled={busy || bills === null || unsaved} onClick={() => void start("invoice")}>
          New invoice
        </Button>
      </div>
      {unsaved ? <p className="mt-2 text-sm">Save your changes to this record first.</p> : null}
      {problem ? <p role="alert" className="mt-2 text-sm text-danger">{problem}</p> : null}
    </Panel>
  );
}
