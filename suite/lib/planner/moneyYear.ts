import { toCsv } from "@/lib/data/csv";
import type { Client } from "./clients";

export interface Owed {
  key: string;
  name: string;
  what: "deposit" | "balance";
  amount: number;
  due: string;
}

/**
 * A year of a planner's fees, from their client records, by the day each is due.
 * Fees with no due date belong to no year and are counted apart. Summed in pence.
 */
export function moneyYear(clients: Client[], year: string, today: string) {
  const months = Array<number>(12).fill(0);
  const overdue: Owed[] = [];
  let booked = 0;
  let paid = 0;
  let undated = 0;
  let commission = 0;
  for (const { id, content } of clients) {
    if (content.stage === "lost") continue;
    if (content.date.startsWith(year)) commission += Math.round(content.commission * 100);
    for (const what of ["deposit", "balance"] as const) {
      const fee = content[what];
      const pence = Math.round(fee.amount * 100);
      if (!fee.due) undated += pence;
      if (pence === 0) continue;
      // Late is late whichever year is being looked at.
      if (!fee.paid && fee.due && fee.due < today) overdue.push({ key: `${id}:${what}`, name: content.name, what, amount: fee.amount, due: fee.due });
      if (!fee.due.startsWith(year)) continue;
      booked += pence;
      months[Number(fee.due.slice(5, 7)) - 1]! += pence;
      if (fee.paid) paid += pence;
    }
  }
  overdue.sort((a, b) => a.due.localeCompare(b.due));
  return { booked: booked / 100, paid: paid / 100, undated: undated / 100, commission: commission / 100, months: months.map((m) => m / 100), overdue };
}

export interface InvoiceRow {
  number: string;
  date: string;
  due: string;
  to: string;
  net: number;
  tax: number;
  total: number;
  paid: boolean;
}

/** For the accountant: one row an invoice. */
export const invoiceCsv = (rows: InvoiceRow[]) =>
  toCsv(
    ["Invoice", "Date", "Pay by", "To", "Before VAT", "VAT", "Total", "Paid"],
    rows.map((r) => [r.number, r.date, r.due, r.to, r.net.toFixed(2), r.tax.toFixed(2), r.total.toFixed(2), r.paid ? "Yes" : "No"]),
  );
