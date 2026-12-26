"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import type { Crew, Quote } from "@/lib/model/types";
import type { QuoteChoice } from "@/lib/money/edit";
import { quoteSum } from "@/lib/money/quotes";
import { pounds } from "@/lib/money/pounds";
import { longDate } from "@/lib/dates";
import { Button } from "@/components/ui/controls";

const CONTROL = "rounded border border-charcoal/15 bg-parchment px-2 py-1 text-sm text-charcoal focus:border-gold";

/** Why the quote cannot go to the budget yet, or null. */
function notReady(quote: Quote): string | null {
  const sum = quoteSum(quote);
  if (!quote.supplier.trim()) return "Name the supplier to use this quote.";
  if (sum.total <= 0) return "Put in the prices to use this quote.";
  if (quote.vat === "added" && quote.vatPercent === null) return "Put in the VAT or tax rate to use this quote.";
  if (sum.deposit !== null && sum.balance === null) return "Check the deposit to use this quote.";
  return null;
}

/** Saves the choice, then keeps the files with the supplier; rejects if a file could not be kept. */
export type Use = (quote: Quote, choice: QuoteChoice, files: File[]) => Promise<void>;

/** Choosing a quote: what will change is shown first, and nothing does until Save. */
export function UseQuote({ quote, crew, use, canKeepFiles }: { quote: Quote; crew: Crew; use: Use; canKeepFiles: boolean }) {
  const [choice, setChoice] = useState<QuoteChoice | null>(null);
  const [said, setSaid] = useState("");
  const [problem, setProblem] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const open = choice !== null;
  // Save and Cancel take their own buttons away: put the keyboard back where it was.
  useEffect(() => {
    if (opened.current && !open) box.current?.querySelector("button")?.focus();
    opened.current = open;
  }, [open]);

  const why = notReady(quote);
  const name = quote.supplier || "New quote";
  if (why) return <p>{why}</p>;

  const start = () => {
    const match = crew.teams.find((t) => t.id === quote.teamId) ?? crew.teams.find((t) => t.name.trim().toLowerCase() === quote.supplier.trim().toLowerCase());
    setSaid("");
    setProblem("");
    setFiles([]);
    setChoice({ teamId: match?.id ?? "", job: "", jobDueOn: "", note: "" });
  };

  return (
    <div ref={box}>
      {choice ? (
        panel(choice)
      ) : (
        <Button icon={Check} onClick={start}>
          Use this quote
        </Button>
      )}
      <p role="status" className="mt-1">
        {said}
      </p>
      {problem ? (
        <p role="alert" className="text-danger">
          {problem}
        </p>
      ) : null}
    </div>
  );

  function panel(choice: QuoteChoice) {
  const sum = quoteSum(quote);
  // A supplier taken away since the panel opened (undo, another device) is a new one again.
  const team = crew.teams.find((t) => t.id === choice.teamId);
  const paidInFull = Boolean(team?.balancePaidOn);
  const job = crew.jobs.find((j) => j.id === quote.jobId);
  const set = (edit: Partial<QuoteChoice>) => setChoice({ ...choice, ...edit });
  const was = (value: string | null) => (value ? ` (now ${value})` : "");
  return (
    <div role="group" aria-label={`Use the quote from ${name}`} className="flex flex-col gap-3 rounded-lg border border-gold p-3">
      <label className="flex flex-wrap items-center gap-2">
        Supplier in the budget
        <select autoFocus value={team?.id ?? ""} onChange={(event) => set({ teamId: event.target.value })} className={`${CONTROL} min-w-0 max-w-full`}>
          <option value="">Add {quote.supplier} as a new supplier</option>
          {crew.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <ul className="flex flex-col gap-1 text-charcoal tabular-nums">
        <li>
          Cost {pounds(sum.total)}
          {was(team?.cost == null ? null : pounds(team.cost))}
        </li>
        {team?.depositPaidOn ? (
          <li>Deposit {team.deposit === null ? "" : `${pounds(team.deposit)} `}is already paid, so it stays.</li>
        ) : sum.deposit === null ? null : (
          <li>
            Deposit {pounds(sum.deposit)}
            {was(team?.deposit == null ? null : pounds(team.deposit))}
          </li>
        )}
        {quote.balanceDueOn ? (
          <li>
            Balance due {longDate(quote.balanceDueOn)}
            {was(team?.balanceDueOn ? longDate(team.balanceDueOn) : null)}
          </li>
        ) : null}
      </ul>
      {job ? (
        <p>Already on your Checklist: {job.label}. Change it there.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            Checklist job (leave empty for none)
            <input value={choice.job} onChange={(event) => set({ job: event.target.value })} placeholder="Such as: give them final numbers" className={CONTROL} />
          </label>
          <label className="flex flex-col gap-1">
            Job due
            <input type="date" disabled={!choice.job.trim()} value={choice.jobDueOn} onChange={(event) => set({ jobDueOn: event.target.value })} className={CONTROL} />
          </label>
        </div>
      )}
      <label className="flex flex-col gap-1">
        Note on the supplier (leave empty for none)
        <textarea value={choice.note} onChange={(event) => set({ note: event.target.value })} placeholder="Such as: arrives 9am, needs power" rows={2} className={CONTROL} />
      </label>
      {canKeepFiles ? (
        <label className="flex flex-col gap-1">
          Keep their quote with them (PDF or photos, up to 10 MB each)
          <input type="file" multiple accept="image/*,application/pdf" onChange={(event) => setFiles([...(event.target.files ?? [])])} className="w-full" />
        </label>
      ) : null}
      {paidInFull ? <p className="text-danger">{team!.name} is marked as paid in full. Change their cost in the Suppliers table instead.</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button
          tone="primary"
          disabled={paidInFull}
          onClick={() => {
            const saved = "Saved to the budget. Undo takes it back.";
            setChoice(null);
            setSaid(files.length === 0 ? saved : `${saved} Keeping their file…`);
            use(quote, { ...choice, teamId: team?.id ?? "" }, files).then(
              () => setSaid(files.length === 0 ? saved : `${saved} Their file is kept, further down this page.`),
              (cause: unknown) => {
                setSaid(saved);
                setProblem(`Their file was not kept. ${cause instanceof Error ? cause.message : String(cause)}`);
              },
            );
          }}
        >
          Save to the budget
        </Button>
        <Button onClick={() => setChoice(null)}>Cancel</Button>
      </div>
    </div>
  );
  }
}
