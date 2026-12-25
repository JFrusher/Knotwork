"use client";

import { useState } from "react";
import { Button, SelectField } from "@/components/ui/controls";
import { download } from "@/lib/data/file";
import { longDate, todayIso } from "@/lib/dates";
import { money } from "@/lib/planner/bills";
import type { Client } from "@/lib/planner/clients";
import { invoiceCsv, moneyYear, type InvoiceRow } from "@/lib/planner/moneyYear";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A planner's fees for a year, and their invoices as a spreadsheet. Only they see it. */
export function MoneyYear({ clients, account }: { clients: Client[]; account: string | null }) {
  const today = todayIso();
  const [year, setYear] = useState(today.slice(0, 4));
  const [problem, setProblem] = useState("");
  const years = [...new Set([year, today.slice(0, 4), ...clients.flatMap((c) => [c.content.date, c.content.deposit.due, c.content.balance.due]).filter(Boolean).map((d) => d.slice(0, 4))])].sort();
  const sum = moneyYear(clients, year, today);
  const most = Math.max(...sum.months, 1);

  async function spreadsheet() {
    setProblem("");
    const response = await fetch("/api/planner/bills?all=invoices").catch(() => null);
    const body = (await response?.json().catch(() => null)) as { account?: string; invoices?: InvoiceRow[]; error?: string } | null;
    if (!response?.ok || !body?.invoices) return setProblem(body?.error ?? "Your invoices could not be loaded.");
    if (body.account !== account) return setProblem("You have signed in to another account. Reload the page.");
    download("invoices.csv", invoiceCsv(body.invoices), "text/csv");
  }

  return (
    <details className="rounded-lg border border-charcoal/10 p-4">
      <summary className="cursor-pointer font-display text-xl text-charcoal">Your money</summary>
      <div className="mt-3 space-y-3 text-sm text-charcoal">
        <SelectField label="Year" value={year} onChange={setYear} options={years.map((y) => ({ value: y, label: y }))} />
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          <dt>Fees due in {year}</dt>
          <dd className="text-right">{money(sum.booked)}</dd>
          <dt>Paid</dt>
          <dd className="text-right">{money(sum.paid)}</dd>
          <dt>Commission from {year} weddings</dt>
          <dd className="text-right">{money(sum.commission)}</dd>
          {sum.undated > 0 ? (
            <>
              <dt>Fees with no due date (any year)</dt>
              <dd className="text-right">{money(sum.undated)}</dd>
            </>
          ) : null}
        </dl>
        {sum.overdue.length > 0 ? (
          <div>
            <h3 className="font-medium text-danger">Overdue</h3>
            <ul>
              {sum.overdue.map((owed) => (
                <li key={owed.key}>
                  {owed.name || "A wedding with no names yet"}: {owed.what} of {money(owed.amount)}, due {longDate(owed.due)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <ul aria-label="By month">
          {sum.months.map((amount, month) =>
            amount === 0 ? null : (
              <li key={month} className="grid grid-cols-[6rem_1fr_auto] items-center gap-2">
                <span>{MONTHS[month]}</span>
                <span aria-hidden className="h-2 rounded bg-gold" style={{ width: `${(amount / most) * 100}%` }} />
                <span className="text-right">{money(amount)}</span>
              </li>
            ),
          )}
        </ul>
        <Button onClick={() => void spreadsheet()}>Download invoices (spreadsheet)</Button>
        {problem ? <p role="alert" className="text-danger">{problem}</p> : null}
      </div>
    </details>
  );
}
