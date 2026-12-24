import { z } from "zod";
import { longDate } from "@/lib/dates";

/** A web address to pay at. Only https: it is put in a link on the invoice. */
const payLink = z.union([z.literal(""), z.url({ protocol: /^https$/ }).startsWith("https://").max(500)], { error: "The payment link must start https://" });

/** How a planner is paid, copied onto each new invoice. */
export const paymentSchema = z.object({ details: z.string().max(2000), link: payLink });

export type Payment = z.infer<typeof paymentSchema>;

export const billSchema = z.object({
  kind: z.enum(["quote", "invoice"]),
  number: z.string().trim().min(1).max(40),
  date: z.iso.date(),
  due: z.union([z.literal(""), z.iso.date()]),
  to: z.string().max(1000),
  lines: z.array(z.object({ text: z.string().max(300), amount: z.number().min(-10_000_000).max(10_000_000) })).max(50),
  /** Per cent added on top; 0 for a planner who is not VAT registered. */
  vat: z.number().min(0).max(100),
  notes: z.string().max(5000),
  paid: z.boolean(),
  // Invoices written before this have none.
  payLink: payLink.default(""),
});

export type Bill = z.infer<typeof billSchema>;

/**
 * One past the highest of this year's, so a gap left by removing one is not filled.
 * shortcut: removing the highest frees its number again; keep a counter if that ever matters.
 */
export function nextNumber(taken: string[], year: string): string {
  const used = taken.map((n) => (n.startsWith(`${year}-`) ? Number(n.slice(year.length + 1)) : 0)).filter(Number.isInteger);
  return `${year}-${String(Math.max(0, ...used) + 1).padStart(3, "0")}`;
}

/** A message asking for a late invoice to be paid, in the planner's own email app. */
export function chaseMailto(bill: Bill, contact: string): string {
  // The record's "how to reach them" is free text: a whole address in it is used, else the planner picks one.
  // Split only where an address cannot go on: an apostrophe or a slash may be part of one.
  const found = contact
    .split(/[\s,;:()<>"]+/)
    .map((word) => word.replace(/^['/.]+|['/.]+$/g, ""))
    .find((word) => /^[^@]+@[^@]+\.[a-z]{2,}$/i.test(word));
  const to = found?.replace(/[?&#%/]/g, encodeURIComponent) ?? "";
  const body = [
    "Hello,",
    `A friendly reminder that invoice ${bill.number} for ${money(totals(bill).total)} was due on ${longDate(bill.due)}.`,
    ...(bill.payLink ? [`You can pay here: ${bill.payLink}`] : []),
    "Thank you.",
  ].join("\r\n\r\n");
  return `mailto:${to}?subject=${encodeURIComponent(`Invoice ${bill.number} is due`)}&body=${encodeURIComponent(body)}`;
}

/** Summed in pence, so the pennies stay exact. */
export function totals({ lines, vat }: Pick<Bill, "lines" | "vat">) {
  const net = lines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  const tax = Math.round((net * vat) / 100);
  return { net: net / 100, tax: tax / 100, total: (net + tax) / 100 };
}

export const money = (pounds: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pounds);
