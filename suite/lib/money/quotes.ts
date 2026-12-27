import type { Quote } from "@/lib/model/types";

/**
 * What a quote will really cost: its lines, then the service charge and the tax
 * that sit on top of them. Worked in pence, so the pennies stay exact.
 */
export function quoteSum(quote: Quote) {
  const pence = quote.lines.map((line) => ({ ...line, pence: Math.round(line.qty * line.each * 100) }));
  const listed = pence.reduce((sum, line) => sum + line.pence, 0);
  const charged = pence.reduce((sum, line) => sum + (line.service ? line.pence : 0), 0);
  const service = Math.round((charged * (quote.servicePercent ?? 0)) / 100);
  // Tax is taken on the service charge too; the page says so, and to check it.
  const vat = quote.vat === "added" ? Math.round(((listed + service) * (quote.vatPercent ?? 0)) / 100) : 0;
  const total = listed + service + vat;
  const deposit =
    quote.deposit === null ? null : quote.depositIsPercent ? Math.round((total * quote.deposit) / 100) : Math.round(quote.deposit * 100);
  return {
    listed: listed / 100,
    service: service / 100,
    vat: vat / 100,
    total: total / 100,
    deposit: deposit === null ? null : deposit / 100,
    balance: deposit === null || deposit > total ? null : (total - deposit) / 100,
  };
}
