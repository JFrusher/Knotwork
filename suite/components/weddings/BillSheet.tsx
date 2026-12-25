import type { Brand } from "@/lib/brand/brand";
import { longDate } from "@/lib/dates";
import { money, totals, type Bill } from "@/lib/planner/bills";

/** A quote or invoice as it prints, and as a client sees it on their link. */
export function BillSheet({ bill, brand }: { bill: Bill; brand: Brand | null }) {
  const title = bill.kind === "quote" ? "Quote" : "Invoice";
  const sum = totals(bill);
  return (
      <article aria-label="What prints" className="mt-8 rounded border border-charcoal/15 bg-white p-6 text-sm text-charcoal print:mt-0 print:border-0 print:p-0">
        {/* Not a <header>: print hides those. */}
        <div className="flex items-start justify-between gap-4">
          <div>
            {/* A data: address, which next/image cannot shrink. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {brand?.logo ? <img src={brand.logo} alt="" className="mb-2 h-16" /> : null}
            <p className="font-display text-xl">{brand?.name}</p>
            <p>{brand?.contact}</p>
            <p>{brand?.website}</p>
          </div>
          <div className="text-right">
            <h2 className="font-display text-2xl">{title}</h2>
            <p>{bill.number}</p>
            <p>{bill.date ? longDate(bill.date) : ""}</p>
            {bill.due ? <p>{bill.kind === "quote" ? "Good until" : "Pay by"} {longDate(bill.due)}</p> : null}
            {bill.paid ? <p>Paid</p> : null}
          </div>
        </div>
        <p className="mt-6 whitespace-pre-line">{bill.to}</p>
        <table className="mt-6 w-full">
          <thead>
            <tr className="border-b border-charcoal/30 text-left">
              <th className="py-1 font-medium">For</th>
              <th className="py-1 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {bill.lines.map((item, at) => (
              <tr key={at} className="border-b border-charcoal/10">
                <td className="py-1">{item.text}</td>
                <td className="py-1 text-right">{money(item.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {bill.vat > 0 ? (
              <>
                <tr>
                  <td className="py-1 text-right">Before VAT</td>
                  <td className="py-1 text-right">{money(sum.net)}</td>
                </tr>
                <tr>
                  <td className="py-1 text-right">VAT {bill.vat}%</td>
                  <td className="py-1 text-right">{money(sum.tax)}</td>
                </tr>
              </>
            ) : null}
            <tr>
              <td className="py-1 text-right font-medium">Total</td>
              <td className="py-1 text-right font-medium">{money(sum.total)}</td>
            </tr>
          </tfoot>
        </table>
        {bill.deposit > 0 ? <p className="mt-6 font-medium">{bill.kind === "quote" ? "Deposit due on accepting" : "Deposit due now"}: {money(bill.deposit)}</p> : null}
        <p className="mt-6 whitespace-pre-line">{bill.notes}</p>
        {bill.kind === "invoice" && bill.payLink ? (
          <p className="mt-3 break-all">
            Pay online:{" "}
            <a href={bill.payLink} target="_blank" rel="noreferrer" className="underline">
              {bill.payLink}
            </a>
          </p>
        ) : null}
      </article>
  );
}
