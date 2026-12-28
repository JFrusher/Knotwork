"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { Crew, Quote, QuoteLine } from "@/lib/model/types";
import type { QuoteChoice } from "@/lib/money/edit";
import { UseQuote } from "./UseQuote";
import { KeepFile, type Member } from "./SupplierFiles";
import { ReadQuote } from "./ReadQuote";
import { newId } from "@/lib/model/ids";
import { quoteSum } from "@/lib/money/quotes";
import { readQuotes } from "@/lib/model/slices";
import { useKnotworkStore } from "@/lib/store/useKnotworkStore";
import { longDate } from "@/lib/dates";
import { Button } from "@/components/ui/controls";
import { NumberInput } from "@/components/ui/NumberInput";
import { EYEBROW } from "@/components/ui/eyebrow";
import { useCash } from "@/lib/money/useCash";
import { symbolOf } from "@/lib/money/pounds";

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal tabular-nums focus:border-gold";
const BIN = "inline-flex size-11 items-center justify-center rounded text-slate hover:text-charcoal";

type Write = (quotes: Quote[], label: string) => void;

const blank = (): Quote => ({
  id: newId("quote"),
  supplier: "",
  what: "",
  lines: [blankLine()],
  servicePercent: null,
  vat: "",
  vatPercent: null,
  deposit: null,
  depositIsPercent: true,
  goodUntil: "",
  balanceDueOn: "",
});

/** `service`: a line added to a quote with a service charge is charged unless unticked. */
const blankLine = (service = false): QuoteLine => ({ id: newId("qline"), text: "", qty: 1, each: 0, service });

/** What suppliers have offered, what each will really cost, and like beside like. */
export function Quotes({
  quotes,
  crew,
  today,
  write,
  use,
  member,
  onKept,
}: {
  quotes: readonly Quote[];
  crew: Crew;
  today: string;
  write: Write;
  use: (quote: Quote, choice: QuoteChoice) => void;
  /** Who may keep a supplier's file: nobody, without an account. */
  member: Member | null;
  onKept: () => void;
}) {
  // Opened for them to check, like a new one.
  const [justRead, setJustRead] = useState("");
  const groups = new Map<string, Quote[]>();
  for (const quote of quotes) {
    const key = quote.what.trim().toLowerCase();
    if (key) groups.set(key, [...(groups.get(key) ?? []), quote]);
  }

  return (
    <section aria-labelledby="quotes" className="mt-10">
      <h2 id="quotes" className={`mb-3 text-slate ${EYEBROW}`}>
        Quotes
      </h2>
      {quotes.length === 0 ? (
        <p className="mb-3 text-sm text-slate">Type in what a supplier has quoted to see what you would really pay, and set quotes side by side.</p>
      ) : null}

      {[...groups.values()]
        .filter((group) => group.length > 1)
        .map((group) => (
          <Compare key={group[0]!.id} quotes={group} />
        ))}

      <ul className="flex flex-col gap-2">
        {quotes.map((quote) => (
          <li key={quote.id}>
            <QuoteCard
              quote={quote}
              startOpen={quote.supplier === "" || quote.id === justRead}
              crew={crew}
              use={use}
              member={member}
              onKept={onKept}
              today={today}
              change={(edit, label = "a quote") => write(quotes.map((q) => (q.id === quote.id ? { ...q, ...edit } : q)), label)}
              remove={() => write(quotes.filter((q) => q.id !== quote.id), "removing a quote")}
            />
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <Button icon={Plus} onClick={() => write([...quotes, blank()], "a new quote")}>
          Add a quote
        </Button>
        <ReadQuote
          add={(quote) => {
            setJustRead(quote.id);
            // The list as it is now, not as it was when they pressed send.
            write([...readQuotes(useKnotworkStore.getState().doc), quote], "reading a quote");
          }}
        />
      </div>
    </section>
  );
}

const vatWords = (quote: Quote) =>
  quote.vat === "included" ? "Included" : quote.vat === "none" ? "Not charged" : quote.vat === "added" ? (quote.vatPercent === null ? "Added, rate not given" : `Added, ${quote.vatPercent}%`) : null;

/** Tax sits on top and nobody has said how much, so the total is short of it. */
const beforeTax = (quote: Quote) => quote.vat === "added" && quote.vatPercent === null;

function Compare({ quotes }: { quotes: Quote[] }) {
  const cash = useCash();
  const sums = quotes.map(quoteSum);
  const rows: Array<[string, Array<string | null>]> = [
    ["You will pay", sums.map((sum, i) => `${cash(sum.total)}${beforeTax(quotes[i]!) ? " before tax" : ""}`)],
    ["VAT or tax", quotes.map(vatWords)],
    ["Service charge", quotes.map((q) => (q.servicePercent === null ? null : `${q.servicePercent}%`))],
    ["Deposit", sums.map((sum) => (sum.deposit === null ? null : cash(sum.deposit)))],
    ["Price held until", quotes.map((q) => (q.goodUntil ? longDate(q.goodUntil) : null))],
  ];
  return (
    <div className="mb-4 overflow-x-auto rounded-lg border border-charcoal/10">
      <table aria-label={`${quotes[0]!.what}: quotes side by side`} className="w-full text-left text-sm">
        <thead className="bg-stone/60">
          <tr>
            <th scope="col" className="px-3 py-2 font-normal text-slate">
              {quotes[0]!.what}
            </th>
            {quotes.map((quote) => (
              <th key={quote.id} scope="col" className="px-3 py-2 font-normal text-charcoal">
                {quote.supplier || "No name"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, cells]) => (
            <tr key={name} className="border-t border-charcoal/10">
              <th scope="row" className="px-3 py-1.5 font-normal text-slate">
                {name}
              </th>
              {cells.map((cell, i) => (
                <td key={quotes[i]!.id} className={`px-3 py-1.5 tabular-nums ${cell === null ? "text-slate italic" : "text-charcoal"}`}>
                  {cell ?? "Not mentioned"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function QuoteCard({
  quote,
  crew,
  today,
  change,
  remove,
  use,
  member,
  onKept,
  startOpen,
}: {
  startOpen: boolean;
  quote: Quote;
  crew: Crew;
  today: string;
  change: (edit: Partial<Quote>, label?: string) => void;
  remove: () => void;
  use: (quote: Quote, choice: QuoteChoice) => void;
  /** Who may keep a supplier's file: nobody, without an account. */
  member: Member | null;
  onKept: () => void;
}) {
  const symbol = useKnotworkStore((s) => symbolOf(s.doc.event));
  const cash = useCash();
  // A new one starts open; typing its name must not snap it shut.
  const [open] = useState(startOpen);
  const sum = quoteSum(quote);
  const name = quote.supplier || "New quote";
  // The supplier this quote is from, once they are one.
  const supplier =
    crew.teams.find((t) => t.id === quote.teamId) ?? crew.teams.find((t) => t.name.trim().toLowerCase() === quote.supplier.trim().toLowerCase());
  const line = (id: string, edit: Partial<QuoteLine>) => change({ lines: quote.lines.map((l) => (l.id === id ? { ...l, ...edit } : l)) });
  const expired = quote.goodUntil !== "" && quote.goodUntil < today;

  return (
    <details open={open} className="rounded-lg border border-charcoal/10 bg-parchment px-4 py-2 text-sm">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-4 gap-y-1">
        <span className="min-w-0 flex-1 text-charcoal">
          {name}
          {quote.what ? <span className="text-slate"> · {quote.what}</span> : null}
        </span>
        {expired ? <span className="text-danger">Price ran out on {longDate(quote.goodUntil)}</span> : null}
        <span className="text-slate">
          You will pay <span className="text-lg text-charcoal tabular-nums">{cash(sum.total)}</span>
        </span>
      </summary>

      <div className="mt-3 flex flex-col gap-3 text-slate">
        <div className="flex flex-wrap gap-3">
          <Words label={`${name}: supplier`} shown="Supplier" value={quote.supplier} onCommit={(supplier) => change({ supplier })} />
          <Words label={`${name}: what it is for`} shown="What for" value={quote.what} onCommit={(what) => change({ what })} />
        </div>

        <ul className="flex flex-col gap-2">
          {quote.lines.map((l, i) => (
            <li key={l.id} className="flex flex-wrap items-center gap-2">
              <input
                key={l.text}
                aria-label={`${name}: item on line ${i + 1}`}
                placeholder="Item"
                defaultValue={l.text}
                onBlur={(event) => event.target.value !== l.text && line(l.id, { text: event.target.value.trim() })}
                className={`${CONTROL} w-full min-w-0 sm:w-auto sm:flex-1`}
              />
              <NumberInput step={0.01} label={`${name}: how many on line ${i + 1}`} value={l.qty} onCommit={(qty) => line(l.id, { qty: qty ?? 0 })} className={`${CONTROL} w-20`} />
              <span aria-hidden>×</span>
              <NumberInput step={0.01} label={`${name}: price of line ${i + 1}`} value={l.each} onCommit={(each) => line(l.id, { each: each ?? 0 })} className={`${CONTROL} w-28`} />
              {quote.servicePercent === null ? null : (
                <label className="flex min-h-11 items-center gap-1">
                  <input type="checkbox" checked={l.service} onChange={(event) => line(l.id, { service: event.target.checked })} />
                  service
                </label>
              )}
              <button type="button" aria-label={`${name}: remove line ${i + 1}`} onClick={() => change({ lines: quote.lines.filter((other) => other.id !== l.id) })} className={BIN}>
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <div>
          <Button icon={Plus} onClick={() => change({ lines: [...quote.lines, blankLine(quote.servicePercent !== null)] })}>
            Add a line
          </Button>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <Field label="Service charge %">
            <NumberInput
              step={0.01}
              label={`${name}: service charge per cent`}
              value={quote.servicePercent}
              // A first charge starts on every line: untick the ones it leaves out.
              onCommit={(servicePercent) =>
                change({ servicePercent, ...(quote.servicePercent === null ? { lines: quote.lines.map((l) => ({ ...l, service: true })) } : {}) })
              }
              className={`${CONTROL} w-24`}
            />
          </Field>
          <Field label="VAT or tax">
            <select aria-label={`${name}: VAT or tax`} value={quote.vat} onChange={(event) => change({ vat: event.target.value as Quote["vat"] })} className={CONTROL}>
              <option value="">It does not say</option>
              <option value="included">In the prices</option>
              <option value="added">Added on top</option>
              <option value="none">Not charged</option>
            </select>
          </Field>
          {quote.vat === "added" ? (
            <Field label="Rate %">
              <NumberInput step={0.01} label={`${name}: VAT or tax rate`} value={quote.vatPercent} onCommit={(vatPercent) => change({ vatPercent })} className={`${CONTROL} w-20`} />
            </Field>
          ) : null}
          <Field label="Deposit">
            <span className="flex gap-1">
              <NumberInput step={0.01} label={`${name}: deposit`} value={quote.deposit} onCommit={(deposit) => change({ deposit })} className={`${CONTROL} w-24`} />
              <select
                aria-label={`${name}: deposit is`}
                value={quote.depositIsPercent ? "percent" : "amount"}
                onChange={(event) => change({ depositIsPercent: event.target.value === "percent" })}
                className={CONTROL}
              >
                <option value="percent">%</option>
                <option value="amount">{symbol}</option>
              </select>
            </span>
          </Field>
          <Field label="Price held until">
            <input type="date" aria-label={`${name}: price held until`} value={quote.goodUntil} onChange={(event) => change({ goodUntil: event.target.value })} className={CONTROL} />
          </Field>
          <Field label="Balance due">
            <input type="date" aria-label={`${name}: balance due on`} value={quote.balanceDueOn} onChange={(event) => change({ balanceDueOn: event.target.value })} className={CONTROL} />
          </Field>
        </div>

        <dl className="grid max-w-sm grid-cols-[1fr_auto] gap-x-4 gap-y-1 tabular-nums">
          <Sum name="The lines" value={sum.listed} />
          {sum.service ? <Sum name="Service charge" value={sum.service} /> : null}
          {sum.vat ? <Sum name="VAT or tax" value={sum.vat} /> : null}
          <Sum name="You will pay" value={sum.total} />
          {sum.deposit === null ? null : <Sum name="Deposit" value={sum.deposit} />}
          {sum.balance === null ? null : <Sum name="Then the balance" value={sum.balance} />}
        </dl>
        {quote.vat === "" ? <p>Ask whether VAT or tax is in these prices.</p> : null}
        {beforeTax(quote) ? <p className="text-danger">Put in the VAT or tax rate: this total is before it.</p> : null}
        {sum.deposit !== null && sum.balance === null ? <p className="text-danger">The deposit is more than the total.</p> : null}
        {sum.vat && sum.service ? <p>Tax is counted on the service charge too. Check that with them.</p> : null}

        <UseQuote quote={quote} crew={crew} use={use} />
        {member && supplier ? <KeepFile key={supplier.id} {...member} teamId={supplier.id} name={supplier.name} onKept={onKept} /> : null}

        <div>
          <Button icon={Trash2} onClick={remove}>
            Remove this quote
          </Button>
        </div>
      </div>
    </details>
  );
}

function Words({ label, shown, value, onCommit }: { label: string; shown: string; value: string; onCommit: (value: string) => void }) {
  return (
    <Field label={shown}>
      <input
        // Keyed on the stored text, so an undo shows through.
        key={value}
        aria-label={label}
        defaultValue={value}
        onBlur={(event) => event.target.value.trim() !== value && onCommit(event.target.value.trim())}
        className={CONTROL}
      />
    </Field>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex flex-col gap-1">
      <span aria-hidden className="text-xs">
        {label}
      </span>
      {children}
    </span>
  );
}

function Sum({ name, value }: { name: string; value: number }) {
  const cash = useCash();
  return (
    <>
      <dt>{name}</dt>
      <dd className="text-right text-charcoal">{cash(value)}</dd>
    </>
  );
}
