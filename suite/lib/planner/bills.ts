import { z } from "zod";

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

/** Summed in pence, so the pennies stay exact. */
export function totals({ lines, vat }: Pick<Bill, "lines" | "vat">) {
  const net = lines.reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  const tax = Math.round((net * vat) / 100);
  return { net: net / 100, tax: tax / 100, total: (net + tax) / 100 };
}

export const money = (pounds: number) => new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(pounds);
